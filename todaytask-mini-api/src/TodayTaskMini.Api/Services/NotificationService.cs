using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed class NotificationService(
    AppDbContext db,
    ICurrentUserService currentUser,
    IDateTimeProvider clock) : INotificationService
{
    public async Task<NotificationListResponse> GetMyNotificationsAsync(
        int limit = 20,
        CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        await EnsureDailyPendingReminderAsync(userId, ct);

        var clampedLimit = Math.Clamp(limit, 1, 50);
        var query = db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId);

        var items = db.Database.IsSqlServer()
            ? await query.OrderByDescending(n => n.CreatedAt).Take(clampedLimit).ToListAsync(ct)
            : (await query.ToListAsync(ct))
                .OrderByDescending(n => n.CreatedAt)
                .ThenByDescending(n => n.Id)
                .Take(clampedLimit)
                .ToList();

        var unreadCount = await db.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, ct);

        return new NotificationListResponse(items.Select(MapToDto).ToList(), unreadCount);
    }

    public async Task<UnreadCountResponse> GetUnreadCountAsync(CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        await EnsureDailyPendingReminderAsync(userId, ct);

        var unreadCount = await db.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, ct);

        return new UnreadCountResponse(unreadCount);
    }

    public async Task<NotificationDto> MarkAsReadAsync(Guid id, CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        var entity = await db.Notifications
            .FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId, ct)
            ?? throw new NotFoundProblemException("ไม่พบการแจ้งเตือนที่ระบุ");

        if (!entity.IsRead)
        {
            entity.IsRead = true;
            entity.ReadAt = clock.UtcNow;
            await db.SaveChangesAsync(ct);
        }

        return MapToDto(entity);
    }

    public async Task MarkAllAsReadAsync(CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        var unreadItems = await db.Notifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(ct);

        if (unreadItems.Count == 0)
        {
            return;
        }

        var now = clock.UtcNow;
        foreach (var item in unreadItems)
        {
            item.IsRead = true;
            item.ReadAt = now;
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task NotifyAdminsAsync(
        string type,
        string title,
        string message,
        string? linkUrl = null,
        Guid? referenceId = null,
        CancellationToken ct = default)
    {
        var adminIds = await db.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRoles.Admin && u.IsActive)
            .Select(u => u.Id)
            .ToListAsync(ct);

        if (adminIds.Count == 0)
        {
            return;
        }

        var now = clock.UtcNow;
        var safeType = NotificationTypes.All.Contains(type) ? type : NotificationTypes.System;

        foreach (var adminId in adminIds)
        {
            db.Notifications.Add(new Notification
            {
                Id = Guid.CreateVersion7(),
                UserId = adminId,
                Type = safeType,
                Title = title,
                Message = message,
                LinkUrl = linkUrl,
                ReferenceId = referenceId,
                IsRead = false,
                ReadAt = null,
                CreatedAt = now
            });
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task NotifyUserAsync(
        Guid userId,
        string type,
        string title,
        string message,
        string? linkUrl = null,
        Guid? referenceId = null,
        CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var safeType = NotificationTypes.All.Contains(type) ? type : NotificationTypes.System;

        db.Notifications.Add(new Notification
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Type = safeType,
            Title = title,
            Message = message,
            LinkUrl = linkUrl,
            ReferenceId = referenceId,
            IsRead = false,
            ReadAt = null,
            CreatedAt = now
        });

        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureDailyPendingReminderAsync(Guid userId, CancellationToken ct)
    {
        var today = clock.BangkokToday;
        var pendingCount = await db.Tasks
            .AsNoTracking()
            .CountAsync(
                t => t.UserId == userId
                     && t.ClosedWithoutWorkReasonCode == null
                     && t.CompletedAt == null
                     && t.TaskDate < today,
                ct);

        if (pendingCount == 0)
        {
            return;
        }

        var bangkokDayStartUtc = new DateTimeOffset(
            today.ToDateTime(TimeOnly.MinValue),
            TimeSpan.FromHours(7)).ToUniversalTime();

        bool alreadyRemindedToday;
        if (db.Database.IsSqlServer())
        {
            alreadyRemindedToday = await db.Notifications
                .AsNoTracking()
                .AnyAsync(
                    n => n.UserId == userId
                         && n.Type == NotificationTypes.TaskPendingReminder
                         && n.CreatedAt >= bangkokDayStartUtc,
                    ct);
        }
        else
        {
            var reminderDates = await db.Notifications
                .AsNoTracking()
                .Where(n => n.UserId == userId && n.Type == NotificationTypes.TaskPendingReminder)
                .Select(n => n.CreatedAt)
                .ToListAsync(ct);
            alreadyRemindedToday = reminderDates.Any(d => d >= bangkokDayStartUtc);
        }

        if (alreadyRemindedToday)
        {
            return;
        }

        db.Notifications.Add(new Notification
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Type = NotificationTypes.TaskPendingReminder,
            Title = "คุณมีงานค้างที่ยังไม่ปิด",
            Message = $"มีงานค้างจากวันก่อน {pendingCount} รายการ กรุณาตรวจสอบและปิดงาน",
            LinkUrl = "/tasks?status=pending",
            ReferenceId = null,
            IsRead = false,
            ReadAt = null,
            CreatedAt = clock.UtcNow
        });

        await db.SaveChangesAsync(ct);
    }

    private static NotificationDto MapToDto(Notification n) => new(
        n.Id,
        n.Type,
        n.Title,
        n.Message,
        n.LinkUrl,
        n.ReferenceId,
        n.IsRead,
        n.ReadAt,
        n.CreatedAt);
}
