using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Services;

namespace TodayTaskMini.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/notifications")]
public sealed class NotificationsController(INotificationService notificationService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<NotificationListResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationListResponse>> GetMine(
        [FromQuery] int limit = 20,
        CancellationToken ct = default)
    {
        var result = await notificationService.GetMyNotificationsAsync(limit, ct);
        return Ok(result);
    }

    [HttpGet("unread-count")]
    [ProducesResponseType<UnreadCountResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<UnreadCountResponse>> GetUnreadCount(CancellationToken ct = default)
    {
        var result = await notificationService.GetUnreadCountAsync(ct);
        return Ok(result);
    }

    [HttpPatch("{id:guid}/read")]
    [ProducesResponseType<NotificationDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<NotificationDto>> MarkAsRead(Guid id, CancellationToken ct = default)
    {
        var updated = await notificationService.MarkAsReadAsync(id, ct);
        return Ok(updated);
    }

    [HttpPatch("read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllAsRead(CancellationToken ct = default)
    {
        await notificationService.MarkAllAsReadAsync(ct);
        return NoContent();
    }
}
