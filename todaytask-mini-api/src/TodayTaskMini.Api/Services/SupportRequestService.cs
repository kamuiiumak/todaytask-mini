using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed class SupportRequestService(
    AppDbContext db,
    IPasswordHashService passwordHashService,
    IRsaEncryptionService rsaEncryptionService,
    ICurrentUserService currentUser,
    IDateTimeProvider clock,
    INotificationService? notificationService = null) : ISupportRequestService
{
    public async Task<CreateSupportRequestResponse> CreateAsync(
        CreateSupportRequestDto request,
        CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var rawUsername = (request.Username ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(rawUsername))
        {
            errors["username"] = ["กรุณาระบุชื่อผู้ใช้"];
        }
        else if (rawUsername.Length > 50)
        {
            errors["username"] = ["ชื่อผู้ใช้ต้องยาวไม่เกิน 50 ตัวอักษร"];
        }

        var requestType = string.IsNullOrWhiteSpace(request.RequestType)
            ? SupportRequestTypes.ForgotPassword
            : request.RequestType.Trim().ToLowerInvariant();
        if (!SupportRequestTypes.All.Contains(requestType))
        {
            errors["requestType"] = ["ประเภทคำขอไม่ถูกต้อง"];
        }

        var contactInfo = string.IsNullOrWhiteSpace(request.ContactInfo)
            ? null
            : request.ContactInfo.Trim();
        if (contactInfo is { Length: > 120 })
        {
            errors["contactInfo"] = ["ช่องทางติดต่อกลับต้องยาวไม่เกิน 120 ตัวอักษร"];
        }

        var message = string.IsNullOrWhiteSpace(request.Message)
            ? null
            : request.Message.Trim();
        if (message is { Length: > 500 })
        {
            errors["message"] = ["รายละเอียดเพิ่มเติมต้องยาวไม่เกิน 500 ตัวอักษร"];
        }

        var requestedPassword = ResolveOptionalPassword(
            request.RequestedPassword,
            request.EncryptedRequestedPassword);

        if (requestType == SupportRequestTypes.ForgotPassword)
        {
            if (string.IsNullOrWhiteSpace(requestedPassword))
            {
                errors["requestedPassword"] = ["กรุณาระบุรหัสผ่านใหม่ที่ต้องการเปลี่ยน"];
            }
            else if (requestedPassword.Length < 8 || requestedPassword.Length > 100)
            {
                errors["requestedPassword"] = ["รหัสผ่านใหม่ต้องมีความยาว 8-100 ตัวอักษร"];
            }
        }
        else if (!string.IsNullOrWhiteSpace(requestedPassword)
            && (requestedPassword.Length < 8 || requestedPassword.Length > 100))
        {
            errors["requestedPassword"] = ["รหัสผ่านใหม่ต้องมีความยาว 8-100 ตัวอักษร"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลคำขอช่วยเหลือไม่ถูกต้อง", errors);
        }

        var normalizedLower = rawUsername.ToLowerInvariant();
        var matchedUser = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username.ToLower() == normalizedLower, ct);

        var now = clock.UtcNow;
        var entity = new SupportRequest
        {
            Id = Guid.CreateVersion7(),
            UserId = matchedUser?.Id,
            Username = matchedUser?.Username ?? rawUsername,
            RequestType = requestType,
            ContactInfo = contactInfo,
            Message = message,
            RequestedPasswordHash = string.IsNullOrWhiteSpace(requestedPassword)
                ? null
                : passwordHashService.HashPassword(requestedPassword),
            Status = SupportRequestStatuses.Pending,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.SupportRequests.Add(entity);
        await db.SaveChangesAsync(ct);

        if (notificationService is not null)
        {
            var typeLabel = requestType switch
            {
                SupportRequestTypes.ForgotPassword => "แจ้งลืมรหัสผ่าน",
                SupportRequestTypes.AccountIssue => "แจ้งปัญหาบัญชี / เข้าสู่ระบบไม่ได้",
                _ => "ขอความช่วยเหลืออื่นๆ"
            };
            var pwSuffix = string.IsNullOrWhiteSpace(entity.RequestedPasswordHash)
                ? string.Empty
                : " (ระบุรหัสใหม่มาแล้ว)";

            await notificationService.NotifyAdminsAsync(
                NotificationTypes.SupportRequestCreated,
                $"คำขอช่วยเหลือใหม่จาก @{entity.Username}",
                $"{typeLabel}{pwSuffix}",
                "/support-requests",
                entity.Id,
                ct);
        }

        // Always return a neutral message so callers cannot enumerate existing usernames.
        return new CreateSupportRequestResponse("ส่งคำขอถึงผู้ดูแลระบบเรียบร้อยแล้ว กรุณารอการติดต่อกลับ");
    }

    public async Task<IReadOnlyList<SupportRequestDto>> GetAllAsync(
        string? status,
        CancellationToken ct = default)
    {
        var query = db.SupportRequests
            .AsNoTracking()
            .Include(r => r.User)
            .AsQueryable();

        var normalizedStatus = status?.Trim().ToLowerInvariant();
        if (normalizedStatus is SupportRequestStatuses.Pending or SupportRequestStatuses.Resolved)
        {
            query = query.Where(r => r.Status == normalizedStatus);
        }

        var list = await query.ToListAsync(ct);

        return list
            .OrderBy(r => r.Status == SupportRequestStatuses.Pending ? 0 : 1)
            .ThenByDescending(r => r.CreatedAt)
            .Select(MapToDto)
            .ToList();
    }

    public async Task<PendingCountResponse> GetPendingCountAsync(CancellationToken ct = default)
    {
        var count = await db.SupportRequests
            .AsNoTracking()
            .CountAsync(r => r.Status == SupportRequestStatuses.Pending, ct);

        return new PendingCountResponse(count);
    }

    public async Task<SupportRequestDto> ResolveAsync(
        Guid id,
        ResolveSupportRequestDto? request,
        CancellationToken ct = default)
    {
        var note = string.IsNullOrWhiteSpace(request?.ResolutionNote)
            ? null
            : request.ResolutionNote.Trim();
        if (note is { Length: > 255 })
        {
            throw new ValidationProblemException(
                "resolutionNote",
                "บันทึกการดำเนินการต้องยาวไม่เกิน 255 ตัวอักษร");
        }

        var entity = await db.SupportRequests
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบคำขอช่วยเหลือ");

        var now = clock.UtcNow;
        entity.Status = SupportRequestStatuses.Resolved;
        entity.RequestedPasswordHash = null;
        entity.ResolutionNote = note ?? entity.ResolutionNote;
        entity.ResolvedBy = currentUser.Username;
        entity.ResolvedAt = now;
        entity.UpdatedAt = now;

        await db.SaveChangesAsync(ct);

        if (notificationService is not null && entity.UserId.HasValue)
        {
            await notificationService.NotifyUserAsync(
                entity.UserId.Value,
                NotificationTypes.SupportRequestResolved,
                "คำขอช่วยเหลือได้รับการดำเนินการแล้ว",
                $"ผู้ดูแลระบบ (@{currentUser.Username}) ดำเนินการคำขอของคุณเรียบร้อยแล้ว",
                "/today",
                entity.Id,
                ct);
        }

        return MapToDto(entity);
    }

    public async Task<SupportRequestDto> ApprovePasswordResetAsync(
        Guid id,
        CancellationToken ct = default)
    {
        var entity = await db.SupportRequests
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบคำขอช่วยเหลือ");

        if (entity.Status == SupportRequestStatuses.Resolved)
        {
            throw new ConflictProblemException("คำขอนี้ดำเนินการเรียบร้อยแล้ว");
        }

        if (entity.User is null)
        {
            throw new ConflictProblemException("ไม่พบบัญชีผู้ใช้ที่ตรงกับคำขอนี้");
        }

        if (string.Equals(entity.User.Role, UserRoles.Admin, StringComparison.OrdinalIgnoreCase))
        {
            throw new ConflictProblemException(
                "ไม่อนุญาตให้อนุมัติเปลี่ยนรหัสผ่านของบัญชีผู้ดูแลระบบผ่านคำขอสาธารณะ กรุณาดำเนินการผ่านเมนูจัดการผู้ใช้งานโดยตรง");
        }

        if (string.IsNullOrWhiteSpace(entity.RequestedPasswordHash))
        {
            throw new ConflictProblemException("คำขอนี้ไม่ได้ระบุรหัสผ่านใหม่ กรุณาใช้ปุ่มรีเซ็ตรหัสผ่าน");
        }

        var now = clock.UtcNow;
        entity.User.PasswordHash = entity.RequestedPasswordHash;
        entity.User.UpdatedAt = now;
        entity.User.UpdatedBy = currentUser.Username;

        entity.RequestedPasswordHash = null;
        entity.Status = SupportRequestStatuses.Resolved;
        entity.ResolutionNote = "อนุมัติเปลี่ยนรหัสผ่านตามคำขอแล้ว";
        entity.ResolvedBy = currentUser.Username;
        entity.ResolvedAt = now;
        entity.UpdatedAt = now;

        await db.SaveChangesAsync(ct);

        if (notificationService is not null && entity.UserId.HasValue)
        {
            await notificationService.NotifyUserAsync(
                entity.UserId.Value,
                NotificationTypes.SupportRequestResolved,
                "อนุมัติเปลี่ยนรหัสผ่านแล้ว",
                "ผู้ดูแลระบบอนุมัติเปลี่ยนรหัสผ่านตามคำขอของคุณเรียบร้อยแล้ว",
                "/today",
                entity.Id,
                ct);
        }

        return MapToDto(entity);
    }

    private string? ResolveOptionalPassword(string? plainPassword, string? encryptedPassword)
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
                    "requestedPassword",
                    "ไม่สามารถถอดรหัสผ่านได้ (คีย์เข้ารหัสอาจเปลี่ยนใหม่) กรุณาลองอีกครั้ง");
            }
        }

        return plainPassword;
    }

    private static SupportRequestDto MapToDto(SupportRequest r) => new(
        r.Id,
        r.UserId,
        r.Username,
        r.User?.DisplayName,
        r.User?.IsActive,
        r.RequestType,
        r.ContactInfo,
        r.Message,
        !string.IsNullOrWhiteSpace(r.RequestedPasswordHash),
        r.Status,
        r.ResolutionNote,
        r.ResolvedBy,
        r.ResolvedAt,
        r.CreatedAt,
        r.UpdatedAt);
}
