namespace TodayTaskMini.Api.Entities;

/// <summary>
/// Valid reason codes for Bonus #46 (closing a task with 0 duration without doing the work).
/// </summary>
public static class ClosedWithoutWorkReasonCodes
{
    public const string CancelledByManager = "cancelled_by_manager";
    public const string ForgotToDo = "forgot_to_do";
    public const string InsufficientTime = "insufficient_time";
    public const string Other = "other";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        CancelledByManager,
        ForgotToDo,
        InsufficientTime,
        Other
    };
}

/// <summary>
/// Represents a daily work log item in `tasks`.
/// Note: `status` is intentionally NOT stored in the database; it is computed from
/// `ClosedWithoutWorkReasonCode`, `CompletedAt`, and `TaskDate` vs Bangkok today.
/// </summary>
public sealed class TaskItem
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid ProjectId { get; set; }
    public Guid CategoryId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public DateOnly TaskDate { get; set; }
    public decimal Duration { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public string? ClosedWithoutWorkReasonCode { get; set; }
    public string? ClosedWithoutWorkNote { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public string? DeleteReason { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }
    public string UpdatedBy { get; set; } = string.Empty;

    public User User { get; set; } = null!;
    public Project Project { get; set; } = null!;
    public Category Category { get; set; } = null!;
}
