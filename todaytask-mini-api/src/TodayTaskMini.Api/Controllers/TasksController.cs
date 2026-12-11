using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Services;

namespace TodayTaskMini.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/tasks")]
public sealed class TasksController(ITaskService taskService) : ControllerBase
{
    [HttpGet("daily")]
    [ProducesResponseType<DailyTasksDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<DailyTasksDto>> GetDaily(
        [FromQuery] DateOnly? date,
        CancellationToken ct)
    {
        var result = await taskService.GetDailyAsync(date, ct);
        return Ok(result);
    }

    [HttpGet]
    [ProducesResponseType<PagedResult<TaskDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<TaskDto>>> GetPaged(
        [FromQuery] TaskQueryParams query,
        CancellationToken ct)
    {
        var result = await taskService.GetPagedAsync(query, ct);
        return Ok(result);
    }

    [HttpGet("summary")]
    [ProducesResponseType<TaskSummaryDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<TaskSummaryDto>> GetSummary(
        [FromQuery] string? month,
        [FromQuery] Guid? projectId,
        [FromQuery] string? q,
        CancellationToken ct)
    {
        var result = await taskService.GetSummaryAsync(month, projectId, q, ct);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<TaskDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<TaskDto>> GetById(Guid id, CancellationToken ct)
    {
        var result = await taskService.GetByIdAsync(id, ct);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType<TaskDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<TaskDto>> Create(
        [FromBody] CreateTaskRequest request,
        CancellationToken ct)
    {
        var created = await taskService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType<TaskDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<TaskDto>> Update(
        Guid id,
        [FromBody] UpdateTaskRequest request,
        CancellationToken ct)
    {
        var updated = await taskService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpPatch("{id:guid}/complete")]
    [ProducesResponseType<TaskDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<TaskDto>> Complete(
        Guid id,
        [FromBody] CompleteTaskRequest request,
        CancellationToken ct)
    {
        var completed = await taskService.CompleteAsync(id, request, ct);
        return Ok(completed);
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SoftDelete(
        Guid id,
        [FromBody] DeleteTaskRequest? request,
        CancellationToken ct)
    {
        await taskService.SoftDeleteAsync(id, request ?? new DeleteTaskRequest(), ct);
        return NoContent();
    }
}
