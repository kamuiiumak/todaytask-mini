namespace TodayTaskMini.Api.Dtos;

public sealed class LoginRequest
{
    public string Username { get; set; } = string.Empty;
    public string? Password { get; set; }
    public string? EncryptedPassword { get; set; }
}

public sealed class RegisterRequest
{
    public string Username { get; set; } = string.Empty;
    public string? Password { get; set; }
    public string? EncryptedPassword { get; set; }
    public string DisplayName { get; set; } = string.Empty;
}

public sealed record PublicKeyResponse(
    string PublicKeyPem,
    string Algorithm);

public sealed record AuthUserDto(
    Guid Id,
    string Username,
    string DisplayName,
    string Role);

public sealed record LoginResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    AuthUserDto User);

public sealed record AuthSessionResponse(
    DateTimeOffset ExpiresAt,
    AuthUserDto User);

public sealed class ChangePasswordRequest
{
    public string? CurrentPassword { get; set; }
    public string? EncryptedCurrentPassword { get; set; }
    public string? NewPassword { get; set; }
    public string? EncryptedNewPassword { get; set; }
}
