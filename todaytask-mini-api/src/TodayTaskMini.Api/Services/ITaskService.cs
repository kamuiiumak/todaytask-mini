using TodayTaskMini.Api.Dtos;

namespace TodayTaskMini.Api.Services;

public interface ITaskService
{
    Task<DailyTasksDto> GetDailyAsync(DateOnly? date, CancellationToken ct = default);
    Task<PagedResult<TaskDto>> GetPagedAsync(TaskQueryParams query, CancellationToken ct = default);
    Task<TaskSummaryDto> GetSummaryAsync(string? month, Guid? projectId, string? q, CancellationToken ct = default);
    Task<TaskDto> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<TaskDto> CreateAsync(CreateTaskRequest request, CancellationToken ct = default);
    Task<TaskDto> UpdateAsync(Guid id, UpdateTaskRequest request, CancellationToken ct = default);
    Task<TaskDto> CompleteAsync(Guid id, CompleteTaskRequest request, CancellationToken ct = default);
    Task SoftDeleteAsync(Guid id, DeleteTaskRequest request, CancellationToken ct = default);
}
