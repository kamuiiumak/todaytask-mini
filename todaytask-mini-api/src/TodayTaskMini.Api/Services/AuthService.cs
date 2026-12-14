using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed partial class AuthService(
    AppDbContext db,
    IPasswordHashService passwordHashService,
    IRsaEncryptionService rsaEncryptionService,
    IJwtTokenService jwtTokenService,
    ICurrentUserService currentUser,
    IDateTimeProvider clock,
    INotificationService? notificationService = null) : IAuthService
{
    [GeneratedRegex(@"^[a-zA-Z0-9._-]{3,50}$")]
    private static partial Regex UsernameRegex();

    public async Task<LoginResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var username = (request.Username ?? string.Empty).Trim();
        var password = ResolvePassword(request.Password, request.EncryptedPassword);

        if (string.IsNullOrEmpty(username))
        {
            errors["username"] = ["กรุณาระบุชื่อผู้ใช้"];
        }

        if (string.IsNullOrEmpty(password))
        {
            errors["password"] = ["กรุณาระบุรหัสผ่าน"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน", errors);
        }

        var normalizedLower = username.ToLowerInvariant();
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username.ToLower() == normalizedLower, ct);

        if (user is null
            || !user.IsActive
            || !passwordHashService.VerifyPassword(password, user.PasswordHash))
        {
            throw new UnauthorizedProblemException("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
        }

        var (token, expiresAt) = jwtTokenService.GenerateToken(user);
        return new LoginResponse(
            token,
            expiresAt,
            new AuthUserDto(user.Id, user.Username, user.DisplayName, user.Role));
    }

    public async Task<LoginResponse> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var rawUsername = (request.Username ?? string.Empty).Trim();
        var displayName = (request.DisplayName ?? string.Empty).Trim();
        var password = ResolvePassword(request.Password, request.EncryptedPassword);

        if (string.IsNullOrEmpty(rawUsername))
        {
            errors["username"] = ["กรุณาระบุชื่อผู้ใช้"];
        }
        else if (!UsernameRegex().IsMatch(rawUsername))
        {
            errors["username"] = ["ชื่อผู้ใช้ต้องเป็น a-z, 0-9, ., _, - ความยาว 3-50 ตัวอักษร"];
        }

        if (string.IsNullOrEmpty(displayName))
        {
            errors["displayName"] = ["กรุณาระบุชื่อที่แสดง"];
        }
        else if (displayName.Length < 2 || displayName.Length > 100)
        {
            errors["displayName"] = ["ชื่อที่แสดงต้องยาว 2-100 ตัวอักษร"];
        }

        if (string.IsNullOrWhiteSpace(password))
        {
            errors["password"] = ["กรุณาระบุรหัสผ่าน"];
        }
        else if (password.Length < 8 || password.Length > 100)
        {
            errors["password"] = ["รหัสผ่านต้องมีความยาว 8-100 ตัวอักษร"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลการสมัครสมาชิกไม่ถูกต้อง", errors);
        }

        var normalizedLower = rawUsername.ToLowerInvariant();
        var duplicate = await db.Users
            .AnyAsync(u => u.Username.ToLower() == normalizedLower, ct);

        if (duplicate)
        {
            throw new ConflictProblemException("username", "ชื่อผู้ใช้นี้ถูกใช้งานแล้ว");
        }

        var now = clock.UtcNow;
        var user = new User
        {
            Id = Guid.CreateVersion7(),
            Username = normalizedLower,
            PasswordHash = passwordHashService.HashPassword(password),
            DisplayName = displayName,
            // Always assign standard employee role on self-registration.
            Role = UserRoles.User,
            IsActive = true,
            CreatedAt = now,
            CreatedBy = normalizedLower,
            UpdatedAt = now,
            UpdatedBy = normalizedLower
        };

        db.Users.Add(user);
        await db.SaveChangesAsync(ct);

        if (notificationService is not null)
        {
            await notificationService.NotifyAdminsAsync(
                NotificationTypes.UserRegistered,
                "มีพนักงานสมัครสมาชิกใหม่",
                $"{displayName} (@{normalizedLower}) เพิ่งสมัครเข้าใช้งานระบบ",
                "/users",
                user.Id,
                ct);
        }

        var (token, expiresAt) = jwtTokenService.GenerateToken(user);
        return new LoginResponse(
            token,
            expiresAt,
            new AuthUserDto(user.Id, user.Username, user.DisplayName, user.Role));
    }

    public async Task<AuthUserDto> GetMeAsync(CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, ct)
            ?? throw new UnauthorizedProblemException("ไม่พบผู้ใช้งาน หรือบัญชีถูกปิดใช้งาน");

        return new AuthUserDto(user.Id, user.Username, user.DisplayName, user.Role);
    }

    public async Task ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var currentPassword = ResolvePassword(
            request.CurrentPassword,
            request.EncryptedCurrentPassword,
            "currentPassword");
        var newPassword = ResolvePassword(
            request.NewPassword,
            request.EncryptedNewPassword,
            "newPassword");

        if (string.IsNullOrEmpty(currentPassword))
        {
            errors["currentPassword"] = ["กรุณาระบุรหัสผ่านเดิม"];
        }

        if (string.IsNullOrWhiteSpace(newPassword))
        {
            errors["newPassword"] = ["กรุณาระบุรหัสผ่านใหม่"];
        }
        else if (newPassword.Length < 8 || newPassword.Length > 100)
        {
            errors["newPassword"] = ["รหัสผ่านใหม่ต้องมีความยาว 8-100 ตัวอักษร"];
        }
        else if (!string.IsNullOrEmpty(currentPassword)
            && string.Equals(currentPassword, newPassword, StringComparison.Ordinal))
        {
            errors["newPassword"] = ["รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลการเปลี่ยนรหัสผ่านไม่ถูกต้อง", errors);
        }

        var userId = currentUser.UserId;
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, ct)
            ?? throw new UnauthorizedProblemException("ไม่พบผู้ใช้งาน หรือบัญชีถูกปิดใช้งาน");

        if (!passwordHashService.VerifyPassword(currentPassword, user.PasswordHash))
        {
            throw new ValidationProblemException("currentPassword", "รหัสผ่านเดิมไม่ถูกต้อง");
        }

        user.PasswordHash = passwordHashService.HashPassword(newPassword);
        user.UpdatedAt = clock.UtcNow;
        user.UpdatedBy = user.Username;

        await db.SaveChangesAsync(ct);
    }

    private string ResolvePassword(
        string? plainPassword,
        string? encryptedPassword,
        string fieldName = "password")
    {
        if (!string.IsNullOrWhiteSpace(encryptedPassword))
        {
            try
            {
                return rsaEncryptionService.Decrypt(encryptedPassword.Trim());
            }
            catch (Exception ex) when (ex is FormatException or CryptographicException)
            {
                throw new ValidationProblemException(
                    fieldName,
                    "ไม่สามารถถอดรหัสผ่านได้ (คีย์เข้ารหัสอาจเปลี่ยนใหม่) กรุณาลองอีกครั้ง");
            }
        }

        return plainPassword ?? string.Empty;
    }
}
