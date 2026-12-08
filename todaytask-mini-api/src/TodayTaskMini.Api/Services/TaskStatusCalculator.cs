using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

/// <summary>
/// Canonical status values derived from task fields rather than stored in the database (A4, B2.8).
/// </summary>
public static class TaskStatuses
{
    public const string ClosedWithoutWork = "closed_without_work";
    public const string Completed = "completed";
    public const string Pending = "pending";
    public const string Active = "active";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        ClosedWithoutWork,
        Completed,
        Pending,
        Active
    };
}

/// <summary>
/// Single authoritative status computation and SQL predicate helper following A4 strict priority:
/// 1. closed_without_work (ClosedWithoutWorkReasonCode != null)
/// 2. completed (CompletedAt != null)
/// 3. pending (TaskDate &lt; bangkokToday)
/// 4. active (otherwise)
/// </summary>
public static class TaskStatusCalculator
{
    public static string Compute(TaskItem task, DateOnly bangkokToday)
        => Compute(task.ClosedWithoutWorkReasonCode, task.CompletedAt, task.TaskDate, bangkokToday);

    public static string Compute(
        string? closedWithoutWorkReasonCode,
        DateTimeOffset? completedAt,
        DateOnly taskDate,
        DateOnly bangkokToday)
    {
        if (closedWithoutWorkReasonCode is not null)
        {
            return TaskStatuses.ClosedWithoutWork;
        }

        if (completedAt.HasValue)
        {
            return TaskStatuses.Completed;
        }

        if (taskDate < bangkokToday)
        {
            return TaskStatuses.Pending;
        }

        return TaskStatuses.Active;
    }

    /// <summary>
    /// Returns an EF Core translatable IQueryable filtered by computed status priority.
    /// </summary>
    public static IQueryable<TaskItem> ApplyStatusFilter(
        IQueryable<TaskItem> query,
        string? status,
        DateOnly bangkokToday)
    {
        if (string.IsNullOrWhiteSpace(status))
        {
            return query;
        }

        return status.Trim().ToLowerInvariant() switch
        {
            TaskStatuses.ClosedWithoutWork => query.Where(t => t.ClosedWithoutWorkReasonCode != null),
            TaskStatuses.Completed => query.Where(t =>
                t.ClosedWithoutWorkReasonCode == null && t.CompletedAt != null),
            TaskStatuses.Pending => query.Where(t =>
                t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate < bangkokToday),
            TaskStatuses.Active => query.Where(t =>
                t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate >= bangkokToday),
            _ => query
        };
    }
}
