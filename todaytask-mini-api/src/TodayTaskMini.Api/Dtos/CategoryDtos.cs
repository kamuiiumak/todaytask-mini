namespace TodayTaskMini.Api.Dtos;

public sealed record CategoryDto(
    Guid Id,
    string NameTh,
    string NameEn,
    bool IsActive,
    int TaskCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed class CreateCategoryRequest
{
    public string NameTh { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}

public sealed class UpdateCategoryRequest
{
    public string NameTh { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}
