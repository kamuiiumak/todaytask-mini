using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;

namespace TodayTaskMini.Api.Controllers;

[Authorize(Roles = UserRoles.Admin)]
[ApiController]
[Route("api/users")]
public sealed class UsersController(IUserAdminService userAdminService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<UserAdminDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<UserAdminDto>>> GetAll(CancellationToken ct)
    {
        var users = await userAdminService.GetAllAsync(ct);
        return Ok(users);
    }

    [HttpPost("{id:guid}/reset-password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResetPassword(
        Guid id,
        [FromBody] ResetUserPasswordRequest request,
        CancellationToken ct)
    {
        await userAdminService.ResetPasswordAsync(id, request, ct);
        return NoContent();
    }

    [HttpPatch("{id:guid}/status")]
    [ProducesResponseType<UserAdminDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<UserAdminDto>> UpdateStatus(
        Guid id,
        [FromBody] UpdateUserStatusRequest request,
        CancellationToken ct)
    {
        var updated = await userAdminService.UpdateStatusAsync(id, request, ct);
        return Ok(updated);
    }
}
