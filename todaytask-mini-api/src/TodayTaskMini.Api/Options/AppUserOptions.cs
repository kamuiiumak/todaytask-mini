namespace TodayTaskMini.Api.Options;

/// <summary>
/// Single fixed user identity for TodayTask Mini (A3 out-of-scope authentication).
/// </summary>
public sealed class AppUserOptions
{
    public const string SectionName = "AppUser";

    public string CurrentUserId { get; set; } = "u-001";
    public string DisplayName { get; set; } = "Thanakorn S.";
}
