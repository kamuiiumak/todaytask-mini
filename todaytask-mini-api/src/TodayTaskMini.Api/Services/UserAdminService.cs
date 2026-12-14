using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed class UserAdminService(
    AppDbContext db,
    IPasswordHashService passwordHashService,
    IRsaEncryptionService rsaEncryptionService,
    ICurrentUserService currentUser,
    IDateTimeProvider clock,
    INotificationService? notificationService = null) : IUserAdminService
{
    public async Task<IReadOnlyList<UserAdminDto>> GetAllAsync(CancellationToken ct = default)
    {
        var users = await db.Users
            .AsNoTracking()
            .OrderBy(u => u.Role == UserRoles.Admin ? 0 : 1)
            .ThenByDescending(u => u.IsActive)
            .ThenBy(u => u.Username)
            .ToListAsync(ct);

        var taskCounts = await db.Tasks
            .AsNoTracking()
            .Where(t => t.DeletedAt == null)
            .GroupBy(t => t.UserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        return users
            .Select(u => new UserAdminDto(
                u.Id,
                u.Username,
                u.DisplayName,
                u.Role,
                u.IsActive,
                taskCounts.GetValueOrDefault(u.Id, 0),
                u.CreatedAt,
                u.UpdatedAt))
            .ToList();
    }

    public async Task ResetPasswordAsync(
        Guid id,
        ResetUserPasswordRequest request,
        CancellationToken ct = default)
    {
        var newPassword = ResolvePassword(request.NewPassword, request.EncryptedNewPassword, "newPassword");

        if (string.IsNullOrWhiteSpace(newPassword))
        {
            throw new ValidationProblemException("newPassword", "กรุณาระบุรหัสผ่านใหม่");
        }

        if (newPassword.Length < 8 || newPassword.Length > 100)
        {
            throw new ValidationProblemException(
                "newPassword",
                "รหัสผ่านใหม่ต้องมีความยาว 8-100 ตัวอักษร");
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบผู้ใช้งาน");

        user.PasswordHash = passwordHashService.HashPassword(newPassword);
        user.UpdatedAt = clock.UtcNow;
        user.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);

        if (notificationService is not null)
        {
            await notificationService.NotifyUserAsync(
                user.Id,
                NotificationTypes.PasswordReset,
                "รหัสผ่านของคุณถูกรีเซ็ต",
                $"ผู้ดูแลระบบ (@{currentUser.Username}) ได้รีเซ็ตรหัสผ่านบัญชีของคุณแล้ว",
                "/today",
                user.Id,
                ct);
        }
    }

    public async Task<UserAdminDto> UpdateStatusAsync(
        Guid id,
        UpdateUserStatusRequest request,
        CancellationToken ct = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบผู้ใช้งาน");

        if (user.Id == currentUser.UserId && !request.IsActive)
        {
            throw new ConflictProblemException("ไม่สามารถปิดใช้งานบัญชีของตนเองได้");
        }

        user.IsActive = request.IsActive;
        user.UpdatedAt = clock.UtcNow;
        user.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);

        var taskCount = await db.Tasks
            .AsNoTracking()
            .CountAsync(t => t.UserId == user.Id && t.DeletedAt == null, ct);

        return new UserAdminDto(
            user.Id,
            user.Username,
            user.DisplayName,
            user.Role,
            user.IsActive,
            taskCount,
            user.CreatedAt,
            user.UpdatedAt);
    }

    private string ResolvePassword(string? plainPassword, string? encryptedPassword, string fieldName)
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
