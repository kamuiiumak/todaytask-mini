using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;
using TodayTaskMini.Api.Data;

namespace TodayTaskMini.Api.Common;

public static class AuthSessionStamp
{
    public const string ClaimType = "sec_stamp";

    public static string Compute(string role, string passwordHash)
    {
        var payload = $"{role}:{passwordHash}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexString(hash.AsSpan(0, 16));
    }

    public static bool Matches(string? claimStamp, string role, string passwordHash)
    {
        if (string.IsNullOrWhiteSpace(claimStamp))
        {
            return false;
        }

        var expected = Compute(role, passwordHash);
        var actualBytes = Encoding.UTF8.GetBytes(claimStamp);
        var expectedBytes = Encoding.UTF8.GetBytes(expected);

        return actualBytes.Length == expectedBytes.Length
            && CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
    }
}

public sealed record AuthSessionValidationResult(bool IsValid, string? FailureDetail = null)
{
    public static AuthSessionValidationResult Valid() => new(true);
    public static AuthSessionValidationResult Invalid(string detail) => new(false, detail);
}

public interface IAuthSessionValidator
{
    Task<AuthSessionValidationResult> ValidateAsync(ClaimsPrincipal principal, CancellationToken ct = default);
}

public sealed class AuthSessionValidator(AppDbContext db) : IAuthSessionValidator
{
    public async Task<AuthSessionValidationResult> ValidateAsync(
        ClaimsPrincipal principal,
        CancellationToken ct = default)
    {
        var rawUserId = principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(rawUserId, out var userId))
        {
            return AuthSessionValidationResult.Invalid("ข้อมูลยืนยันตัวตนไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่");
        }

        var claimStamp = principal.FindFirstValue(AuthSessionStamp.ClaimType);
        if (string.IsNullOrWhiteSpace(claimStamp))
        {
            return AuthSessionValidationResult.Invalid("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
        }

        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.IsActive, u.Role, u.PasswordHash })
            .FirstOrDefaultAsync(ct);

        if (user is null || !user.IsActive)
        {
            return AuthSessionValidationResult.Invalid("บัญชีผู้ใช้งานถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ");
        }

        if (!AuthSessionStamp.Matches(claimStamp, user.Role, user.PasswordHash))
        {
            return AuthSessionValidationResult.Invalid("รหัสผ่านหรือสิทธิ์การใช้งานมีการเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่");
        }

        return AuthSessionValidationResult.Valid();
    }
}
