using TodayTaskMini.Api.Dtos;

namespace TodayTaskMini.Api.Services;

public interface INotificationService
{
    Task<NotificationListResponse> GetMyNotificationsAsync(int limit = 20, CancellationToken ct = default);
    Task<UnreadCountResponse> GetUnreadCountAsync(CancellationToken ct = default);
    Task<NotificationDto> MarkAsReadAsync(Guid id, CancellationToken ct = default);
    Task MarkAllAsReadAsync(CancellationToken ct = default);
    Task NotifyAdminsAsync(
        string type,
        string title,
        string message,
        string? linkUrl = null,
        Guid? referenceId = null,
        CancellationToken ct = default);
    Task NotifyUserAsync(
        Guid userId,
        string type,
        string title,
        string message,
        string? linkUrl = null,
        Guid? referenceId = null,
        CancellationToken ct = default);
}
