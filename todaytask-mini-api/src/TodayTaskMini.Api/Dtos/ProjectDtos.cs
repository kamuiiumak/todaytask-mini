namespace TodayTaskMini.Api.Dtos;

public sealed record ProjectDto(
    Guid Id,
    string Code,
    string Name,
    string Color,
    string Status,
    int TaskCount,
    decimal TotalHours,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed class CreateProjectRequest
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#28376E";
    public string Status { get; set; } = "active";
}

public sealed class UpdateProjectRequest
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#28376E";
    public string Status { get; set; } = "active";
}
