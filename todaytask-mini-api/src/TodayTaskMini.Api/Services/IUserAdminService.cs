using TodayTaskMini.Api.Dtos;

namespace TodayTaskMini.Api.Services;

public interface IUserAdminService
{
    Task<IReadOnlyList<UserAdminDto>> GetAllAsync(CancellationToken ct = default);
    Task ResetPasswordAsync(Guid id, ResetUserPasswordRequest request, CancellationToken ct = default);
    Task<UserAdminDto> UpdateStatusAsync(Guid id, UpdateUserStatusRequest request, CancellationToken ct = default);
}
