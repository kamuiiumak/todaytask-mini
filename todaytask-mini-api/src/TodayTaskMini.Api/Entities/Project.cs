namespace TodayTaskMini.Api.Entities;

/// <summary>
/// Valid lifecycle statuses for a project (rule P2).
/// </summary>
public static class ProjectStatuses
{
    public const string Active = "active";
    public const string OnHold = "on_hold";
    public const string Completed = "completed";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Active,
        OnHold,
        Completed
    };
}

/// <summary>
/// Represents a project master record in `projects`. Projects cannot be deleted (rule P3).
/// </summary>
public sealed class Project
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#28376E";
    public string Status { get; set; } = ProjectStatuses.Active;
    public DateTimeOffset CreatedAt { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }
    public string UpdatedBy { get; set; } = string.Empty;

    public ICollection<TaskItem> Tasks { get; set; } = [];
}
