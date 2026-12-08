namespace TodayTaskMini.Api.Dtos;

public sealed record TaskProjectRefDto(
    Guid Id,
    string Code,
    string Name,
    string Color);

public sealed record TaskCategoryRefDto(
    Guid Id,
    string NameTh,
    string NameEn);

public sealed record TaskDto(
    Guid Id,
    string Title,
    string? Description,
    DateOnly TaskDate,
    decimal Duration,
    string Status,
    DateTimeOffset? CompletedAt,
    TaskProjectRefDto Project,
    TaskCategoryRefDto Category);

public sealed record DailyTasksDto(
    DateOnly Date,
    IReadOnlyList<TaskDto> Items,
    decimal TotalHours,
    int CompletedCount,
    int TotalCount);

public sealed record TaskSummaryDto(
    int Active,
    int Completed,
    int Pending,
    int ClosedWithoutWork,
    int Total);

public sealed class TaskQueryParams
{
    public string? Q { get; set; }
    public string? Month { get; set; }
    public string? Status { get; set; }
    public Guid? ProjectId { get; set; }
    public string? Sort { get; set; }
    public string? Order { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public sealed class CreateTaskRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid ProjectId { get; set; }
    public Guid CategoryId { get; set; }
    public DateOnly TaskDate { get; set; }
    public decimal Duration { get; set; }
}

public sealed class UpdateTaskRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid ProjectId { get; set; }
    public Guid CategoryId { get; set; }
    public DateOnly TaskDate { get; set; }
    public decimal Duration { get; set; }
}

public sealed class CompleteTaskRequest
{
    public decimal Duration { get; set; }
    public string? ReasonCode { get; set; }
    public string? ReasonNote { get; set; }
}

public sealed class DeleteTaskRequest
{
    public string Reason { get; set; } = string.Empty;
}
