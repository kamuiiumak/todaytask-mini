using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Services;

namespace TodayTaskMini.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    IAuthService authService,
    IRsaEncryptionService rsaEncryptionService) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("public-key")]
    [ProducesResponseType(typeof(PublicKeyResponse), StatusCodes.Status200OK)]
    public ActionResult<PublicKeyResponse> GetPublicKey()
        => Ok(new PublicKeyResponse(rsaEncryptionService.PublicKeyPem, "RSA-OAEP-256"));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicyNames.AuthLogin)]
    [HttpPost("login")]
    [ProducesResponseType<AuthSessionResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<AuthSessionResponse>> Login(
        [FromBody] LoginRequest request,
        CancellationToken ct)
    {
        var result = await authService.LoginAsync(request, ct);
        AppendAuthCookie(result.AccessToken, result.ExpiresAt);
        return Ok(new AuthSessionResponse(result.ExpiresAt, result.User));
    }

    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicyNames.AuthRegister)]
    [HttpPost("register")]
    [ProducesResponseType<AuthSessionResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<AuthSessionResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken ct)
    {
        var result = await authService.RegisterAsync(request, ct);
        AppendAuthCookie(result.AccessToken, result.ExpiresAt);
        return StatusCode(StatusCodes.Status201Created, new AuthSessionResponse(result.ExpiresAt, result.User));
    }

    [AllowAnonymous]
    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult Logout()
    {
        ClearAuthCookie();
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    [ProducesResponseType<AuthUserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<AuthUserDto>> GetMe(CancellationToken ct)
    {
        var user = await authService.GetMeAsync(ct);
        return Ok(user);
    }

    [Authorize]
    [HttpPost("change-password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken ct)
    {
        await authService.ChangePasswordAsync(request, ct);
        return NoContent();
    }

    private void AppendAuthCookie(string accessToken, DateTimeOffset expiresAt)
    {
        Response.Cookies.Append(
            AuthCookieDefaults.AccessTokenCookieName,
            accessToken,
            new CookieOptions
            {
                HttpOnly = true,
                Secure = Request.IsHttps,
                SameSite = SameSiteMode.Lax,
                Path = "/",
                Expires = expiresAt,
                IsEssential = true
            });
    }

    private void ClearAuthCookie()
    {
        Response.Cookies.Delete(
            AuthCookieDefaults.AccessTokenCookieName,
            new CookieOptions
            {
                HttpOnly = true,
                Secure = Request.IsHttps,
                SameSite = SameSiteMode.Lax,
                Path = "/"
            });
    }
}
