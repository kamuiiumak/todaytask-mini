namespace TodayTaskMini.Api.Entities;

/// <summary>
/// Represents a work category master record in `categories`.
/// </summary>
public sealed class Category
{
    public Guid Id { get; set; }
    public string NameTh { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }
    public string UpdatedBy { get; set; } = string.Empty;

    public ICollection<TaskItem> Tasks { get; set; } = [];
}
