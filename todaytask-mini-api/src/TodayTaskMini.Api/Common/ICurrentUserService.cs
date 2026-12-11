using System.Security.Claims;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Common;

/// <summary>
/// Provides the authenticated user identity and role derived from JWT claims.
/// </summary>
public interface ICurrentUserService
{
    Guid UserId { get; }
    string Username { get; }
    string DisplayName { get; }
    string Role { get; }
    bool IsAdmin { get; }
    bool IsAuthenticated { get; }
}

/// <summary>
/// Reads authenticated user claims from the active HTTP request context.
/// </summary>
public sealed class HttpContextCurrentUserService(IHttpContextAccessor httpContextAccessor)
    : ICurrentUserService
{
    private ClaimsPrincipal? Principal => httpContextAccessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public Guid UserId
    {
        get
        {
            if (!IsAuthenticated)
            {
                throw new UnauthorizedProblemException("กรุณาเข้าสู่ระบบก่อนใช้งาน");
            }

            var rawId = Principal!.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? Principal!.FindFirstValue("sub");

            if (!Guid.TryParse(rawId, out var userId))
            {
                throw new UnauthorizedProblemException("ข้อมูลยืนยันตัวตนไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่");
            }

            return userId;
        }
    }

    public string Username
        => Principal?.FindFirstValue(ClaimTypes.Name)
           ?? Principal?.FindFirstValue("username")
           ?? "system";

    public string DisplayName
        => Principal?.FindFirstValue("display_name")
           ?? Username;

    public string Role
        => Principal?.FindFirstValue(ClaimTypes.Role)
           ?? Principal?.FindFirstValue("role")
           ?? UserRoles.User;

    public bool IsAdmin => string.Equals(Role, UserRoles.Admin, StringComparison.OrdinalIgnoreCase);
}
