using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Options;

namespace TodayTaskMini.Api.Services;

public sealed class JwtTokenService(
    IOptions<JwtOptions> jwtOptions,
    IDateTimeProvider clock) : IJwtTokenService
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    public (string Token, DateTimeOffset ExpiresAt) GenerateToken(User user)
    {
        var now = clock.UtcNow;
        var expiresAt = now.AddMinutes(_jwt.ExpiresInMinutes);

        var keyBytes = Encoding.UTF8.GetBytes(_jwt.Key);
        var signingKey = new SymmetricSecurityKey(keyBytes);
        var credentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Username),
            new("display_name", user.DisplayName),
            new(ClaimTypes.Role, user.Role),
            new(AuthSessionStamp.ClaimType, AuthSessionStamp.Compute(user.Role, user.PasswordHash)),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = _jwt.Issuer,
            Audience = _jwt.Audience,
            Subject = new ClaimsIdentity(claims),
            NotBefore = now.UtcDateTime,
            Expires = expiresAt.UtcDateTime,
            IssuedAt = now.UtcDateTime,
            SigningCredentials = credentials
        };

        var tokenString = new JsonWebTokenHandler().CreateToken(descriptor);
        return (tokenString, expiresAt);
    }
}
