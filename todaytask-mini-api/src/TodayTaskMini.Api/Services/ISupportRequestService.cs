using TodayTaskMini.Api.Dtos;

namespace TodayTaskMini.Api.Services;

public interface ISupportRequestService
{
    Task<CreateSupportRequestResponse> CreateAsync(CreateSupportRequestDto request, CancellationToken ct = default);
    Task<IReadOnlyList<SupportRequestDto>> GetAllAsync(string? status, CancellationToken ct = default);
    Task<PendingCountResponse> GetPendingCountAsync(CancellationToken ct = default);
    Task<SupportRequestDto> ResolveAsync(Guid id, ResolveSupportRequestDto? request, CancellationToken ct = default);
    Task<SupportRequestDto> ApprovePasswordResetAsync(Guid id, CancellationToken ct = default);
}
