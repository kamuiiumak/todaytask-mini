namespace TodayTaskMini.Api.Entities;

/// <summary>
/// Supported application roles for RBAC separation between employees and admins.
/// </summary>
public static class UserRoles
{
    public const string User = "user";
    public const string Admin = "admin";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        User,
        Admin
    };
}

/// <summary>
/// Represents an authenticated user account in `users`.
/// </summary>
public sealed class User
{
    public Guid Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Role { get; set; } = UserRoles.User;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }
    public string UpdatedBy { get; set; } = string.Empty;

    public ICollection<TaskItem> Tasks { get; set; } = [];
}
