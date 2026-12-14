using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;

namespace TodayTaskMini.Api.Controllers;

[ApiController]
[Route("api/support-requests")]
public sealed class SupportRequestsController(ISupportRequestService supportRequestService) : ControllerBase
{
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicyNames.SupportRequestCreate)]
    [HttpPost]
    [ProducesResponseType<CreateSupportRequestResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<CreateSupportRequestResponse>> Create(
        [FromBody] CreateSupportRequestDto request,
        CancellationToken ct)
    {
        var response = await supportRequestService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, response);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<SupportRequestDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<SupportRequestDto>>> GetAll(
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var items = await supportRequestService.GetAllAsync(status, ct);
        return Ok(items);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpGet("pending-count")]
    [ProducesResponseType<PendingCountResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PendingCountResponse>> GetPendingCount(CancellationToken ct)
    {
        var result = await supportRequestService.GetPendingCountAsync(ct);
        return Ok(result);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpPatch("{id:guid}/resolve")]
    [ProducesResponseType<SupportRequestDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SupportRequestDto>> Resolve(
        Guid id,
        [FromBody] ResolveSupportRequestDto? request,
        CancellationToken ct)
    {
        var updated = await supportRequestService.ResolveAsync(id, request, ct);
        return Ok(updated);
    }

    [Authorize(Roles = UserRoles.Admin)]
    [HttpPost("{id:guid}/approve-password-reset")]
    [ProducesResponseType<SupportRequestDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<SupportRequestDto>> ApprovePasswordReset(
        Guid id,
        CancellationToken ct)
    {
        var updated = await supportRequestService.ApprovePasswordResetAsync(id, ct);
        return Ok(updated);
    }
}
