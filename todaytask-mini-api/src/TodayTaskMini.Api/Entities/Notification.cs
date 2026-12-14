namespace TodayTaskMini.Api.Entities;

public static class NotificationTypes
{
    public const string SupportRequestCreated = "support_request_created";
    public const string SupportRequestResolved = "support_request_resolved";
    public const string UserRegistered = "user_registered";
    public const string TaskPendingReminder = "task_pending_reminder";
    public const string PasswordReset = "password_reset";
    public const string System = "system";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        SupportRequestCreated,
        SupportRequestResolved,
        UserRegistered,
        TaskPendingReminder,
        PasswordReset,
        System
    };
}

/// <summary>
/// Represents an in-app notification item delivered to a specific user in `notifications`.
/// </summary>
public sealed class Notification
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Type { get; set; } = NotificationTypes.System;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? LinkUrl { get; set; }
    public Guid? ReferenceId { get; set; }
    public bool IsRead { get; set; }
    public DateTimeOffset? ReadAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }

    public User User { get; set; } = null!;
}
