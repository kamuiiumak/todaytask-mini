namespace TodayTaskMini.Api.Options;

/// <summary>
/// Configuration for stateless HMAC-SHA256 JWT authentication.
/// </summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Key { get; set; } = string.Empty;
    public string Issuer { get; set; } = "TodayTaskMini.Api";
    public string Audience { get; set; } = "TodayTaskMini.Web";
    public int ExpiresInMinutes { get; set; } = 480;
}
