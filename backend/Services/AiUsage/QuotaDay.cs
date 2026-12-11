// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.AiUsage;

/// <summary>
/// Gemini's free quota resets at midnight Pacific time, so usage is counted per Pacific day,
/// and "resting until" is the next Pacific midnight (summer and winter time handled).
/// </summary>
public static class QuotaDay
{
    private static readonly TimeZoneInfo Pacific = FindPacific();

    /// <summary>The quota day a moment (UTC) falls on.</summary>
    public static DateOnly For(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(AsUtc(utc), Pacific));

    /// <summary>When the quota day that a moment (UTC) falls on ends, in UTC.</summary>
    public static DateTime ResetsAt(DateTime utc)
    {
        var next = For(utc).AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(next, Pacific); // midnight is never skipped (changes are at 2:00)
    }

    private static DateTime AsUtc(DateTime t) => t.Kind == DateTimeKind.Utc ? t : DateTime.SpecifyKind(t, DateTimeKind.Utc);

    private static TimeZoneInfo FindPacific()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Los_Angeles");
        }
        catch (TimeZoneNotFoundException)
        {
            // A container without time zone data: winter time all year (off by an hour in summer).
            return TimeZoneInfo.CreateCustomTimeZone("Pacific (fixed)", TimeSpan.FromHours(-8), "Pacific", "Pacific");
        }
    }
}
