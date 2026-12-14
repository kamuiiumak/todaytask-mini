namespace TodayTaskMini.Api.Entities;

public static class SupportRequestTypes
{
    public const string ForgotPassword = "forgot_password";
    public const string AccountIssue = "account_issue";
    public const string Other = "other";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        ForgotPassword,
        AccountIssue,
        Other
    };
}

public static class SupportRequestStatuses
{
    public const string Pending = "pending";
    public const string Resolved = "resolved";
}

public sealed class SupportRequest
{
    public Guid Id { get; set; }
    public Guid? UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string RequestType { get; set; } = SupportRequestTypes.ForgotPassword;
    public string? ContactInfo { get; set; }
    public string? Message { get; set; }
    public string? RequestedPasswordHash { get; set; }
    public string Status { get; set; } = SupportRequestStatuses.Pending;
    public string? ResolutionNote { get; set; }
    public string? ResolvedBy { get; set; }
    public DateTimeOffset? ResolvedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public User? User { get; set; }
}
