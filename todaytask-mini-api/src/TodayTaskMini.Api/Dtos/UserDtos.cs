namespace TodayTaskMini.Api.Dtos;

public sealed record UserAdminDto(
    Guid Id,
    string Username,
    string DisplayName,
    string Role,
    bool IsActive,
    int TaskCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed class ResetUserPasswordRequest
{
    public string? NewPassword { get; set; }
    public string? EncryptedNewPassword { get; set; }
}

public sealed class UpdateUserStatusRequest
{
    public bool IsActive { get; set; }
}
