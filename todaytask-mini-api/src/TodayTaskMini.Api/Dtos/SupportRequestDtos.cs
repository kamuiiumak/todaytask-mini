namespace TodayTaskMini.Api.Dtos;

public sealed class CreateSupportRequestDto
{
    public string Username { get; set; } = string.Empty;
    public string? RequestType { get; set; }
    public string? ContactInfo { get; set; }
    public string? Message { get; set; }
    public string? RequestedPassword { get; set; }
    public string? EncryptedRequestedPassword { get; set; }
}

public sealed record CreateSupportRequestResponse(string Message);

public sealed class ResolveSupportRequestDto
{
    public string? ResolutionNote { get; set; }
}

public sealed record SupportRequestDto(
    Guid Id,
    Guid? UserId,
    string Username,
    string? DisplayName,
    bool? UserIsActive,
    string RequestType,
    string? ContactInfo,
    string? Message,
    bool HasRequestedPassword,
    string Status,
    string? ResolutionNote,
    string? ResolvedBy,
    DateTimeOffset? ResolvedAt,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record PendingCountResponse(int PendingCount);
