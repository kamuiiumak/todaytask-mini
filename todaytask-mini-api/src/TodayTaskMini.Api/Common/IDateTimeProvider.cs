namespace TodayTaskMini.Api.Common;

/// <summary>
/// Provides current UTC timestamp and Bangkok (UTC+7) calendar date for testability.
/// </summary>
public interface IDateTimeProvider
{
    DateTimeOffset UtcNow { get; }
    DateOnly BangkokToday { get; }
}

/// <summary>
/// Production date/time provider anchored to Asia/Bangkok (SE Asia Standard Time, UTC+7).
/// </summary>
public sealed class SystemDateTimeProvider : IDateTimeProvider
{
    private static readonly TimeZoneInfo BangkokTimeZone = ResolveBangkokTimeZone();

    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;

    public DateOnly BangkokToday
    {
        get
        {
            var bangkokNow = TimeZoneInfo.ConvertTime(UtcNow, BangkokTimeZone);
            return DateOnly.FromDateTime(bangkokNow.DateTime);
        }
    }

    private static TimeZoneInfo ResolveBangkokTimeZone()
    {
        // Linux/macOS uses IANA id; Windows uses SE Asia Standard Time.
        if (TimeZoneInfo.TryFindSystemTimeZoneById("Asia/Bangkok", out var ianaZone))
        {
            return ianaZone;
        }

        if (TimeZoneInfo.TryFindSystemTimeZoneById("SE Asia Standard Time", out var winZone))
        {
            return winZone;
        }

        return TimeZoneInfo.CreateCustomTimeZone(
            "Asia/Bangkok",
            TimeSpan.FromHours(7),
            "(UTC+07:00) Bangkok",
            "SE Asia Standard Time");
    }
}
