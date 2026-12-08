namespace TodayTaskMini.Api.Options;

/// <summary>
/// Configuration values governing task duration, backdating, and description rules.
/// </summary>
public sealed class TaskRulesOptions
{
    public const string SectionName = "TaskRules";

    public decimal WarningHoursPerDay { get; set; } = 9m;
    public decimal HardLimitHoursPerDay { get; set; } = 14m;
    public int MaxBackdateDays { get; set; } = 5;
    public int MinDescriptionLength { get; set; } = 15;
    public decimal DurationStep { get; set; } = 0.25m;
    public int MinDeleteReasonLength { get; set; } = 10;
}
