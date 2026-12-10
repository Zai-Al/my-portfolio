// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using PortfolioApi.Services.Caching;

namespace PortfolioApi.Services.Visitors;

/// <summary>GoatCounter settings: the site's code (CODE.goatcounter.com) and a read-only API key.</summary>
public class GoatCounterOptions
{
    public const string Section = "GoatCounter";
    /// <summary>The account's code, e.g. "my-site" for my-site.goatcounter.com. Not secret.</summary>
    public string? Code { get; set; }
    /// <summary>An API key with only "Read statistics", for this one site. Secret.</summary>
    public string? ApiKey { get; set; }
}

// --- What the admin Dashboard shows ---
/// <summary>One day: visitors to pages, and visitors who triggered an event.</summary>
public record DayCount(DateOnly Date, int Visitors, int Events);
public record NamedCount(string Name, int Count);
/// <summary>A custom event ("terminal-command") and what it carried ("whoami"), most used first.</summary>
public record EventCount(string Name, int Count, IReadOnlyList<NamedCount> Details);
public record VisitorSummary(int Days, DateOnly From, DateOnly To,
    int Visitors, int PreviousVisitors, int Events, int PreviousEvents,
    IReadOnlyList<DayCount> Daily, IReadOnlyList<NamedCount> Pages, IReadOnlyList<NamedCount> Referrers,
    IReadOnlyList<NamedCount> Countries, IReadOnlyList<EventCount> EventCounts,
    bool Partial, string DashboardUrl, DateTime FetchedAt);

/// <summary>GoatCounter didn't answer usefully (down, limit, bad key). The message is for the admin.</summary>
public class VisitorStatsUnavailableException(string message) : Exception(message);

/// <summary>
/// Visitor numbers for the admin Dashboard, read from GoatCounter's API (read only). GoatCounter
/// counts visitors, not raw page views, and has no cookies. Its limit is 4 requests a second, so
/// the calls take turns, spaced out, with one retry after "too many requests"; an answer is reused
/// for 5 minutes per range (the last one is shown at once; "refresh" waits for a new one).
/// </summary>
public partial class VisitorStats
{
    public static readonly int[] AllowedDays = [7, 30, 90];
    public static readonly TimeSpan CacheFor = TimeSpan.FromMinutes(5);
    /// <summary>GoatCounter returns at most 100 paths at once; events and pages share that list.</summary>
    private const int PathLimit = 100;
    private const int TopLimit = 10;

    private readonly HttpClient _http;
    private readonly IMemoryCache _cache;
    private readonly string? _code;
    private readonly TimeProvider _clock;
    private readonly TimeSpan _gap;

    // GoatCounter's limit (4 a second) is per key, so calls from the whole API take turns, at
    // least MinGap apart.
    public static readonly TimeSpan MinGap = TimeSpan.FromMilliseconds(300);
    private static readonly SemaphoreSlim Turn = new(1, 1);
    private static DateTime _lastCall = DateTime.MinValue;

    /// <param name="gap">Time between calls; MinGap unless a test sets another.</param>
    public VisitorStats(HttpClient http, IOptions<GoatCounterOptions> options, IMemoryCache cache,
        TimeProvider? clock = null, TimeSpan? gap = null)
    {
        _http = http;
        _cache = cache;
        _clock = clock ?? TimeProvider.System;
        _gap = gap ?? MinGap;
        var code = options.Value.Code?.Trim().ToLowerInvariant();
        // The code becomes part of a host name, so only a plain one is used.
        _code = !string.IsNullOrEmpty(code) && CodePattern().IsMatch(code) ? code : null;
        if (_code is not null) _http.BaseAddress ??= new Uri($"https://{_code}.goatcounter.com/api/v0/");
        _http.DefaultRequestHeaders.Accept.ParseAdd("application/json");
        if (!string.IsNullOrWhiteSpace(options.Value.ApiKey))
            _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.ApiKey.Trim());
        Configured = _code is not null && !string.IsNullOrWhiteSpace(options.Value.ApiKey);
    }

    [GeneratedRegex("^[a-z0-9][a-z0-9-]{0,49}$")]
    private static partial Regex CodePattern();

    public bool Configured { get; }

    /// <param name="days">7, 30 or 90, ending today (UTC).</param>
    /// <param name="waitForFresh">"refresh": wait for a new answer if the last is over 5 minutes old.</param>
    public Task<VisitorSummary> GetSummaryAsync(int days, CancellationToken ct, bool waitForFresh = false)
    {
        if (!AllowedDays.Contains(days)) throw new ArgumentOutOfRangeException(nameof(days));
        return _cache.GetRefreshingAsync($"visitors-{days}", CacheFor, c => LoadAsync(days, c), waitForFresh, ct);
    }

    private async Task<VisitorSummary> LoadAsync(int days, CancellationToken ct)
    {
        if (!Configured) throw new VisitorStatsUnavailableException("GoatCounter isn't set up (GoatCounter:Code and GoatCounter:ApiKey).");

        // Whole days up to the end of the current hour (GoatCounter wants hour-rounded times).
        var now = _clock.GetUtcNow().UtcDateTime;
        var end = new DateTime(now.Year, now.Month, now.Day, now.Hour, 0, 0, DateTimeKind.Utc).AddHours(1);
        var start = now.Date.AddDays(-(days - 1));
        var previousStart = start.AddDays(-days);

        // One after another: GoatCounter allows 4 requests a second.
        var total = await GetAsync<TotalResponse>($"stats/total?{Range(start, end)}", ct);
        var previous = await GetAsync<TotalResponse>($"stats/total?{Range(previousStart, start)}", ct);
        var hits = await GetAsync<HitsResponse>($"stats/hits?{Range(start, end)}&limit={PathLimit}&group=day", ct);
        var refs = await GetAsync<StatsResponse>($"stats/toprefs?{Range(start, end)}&limit={TopLimit}", ct);
        var countries = await GetAsync<StatsResponse>($"stats/locations?{Range(start, end)}&limit={TopLimit}", ct);

        var eventRows = hits.Hits.Where(h => h.Event).ToList();
        var eventsPerDay = eventRows
            .SelectMany(h => h.Stats ?? [])
            .GroupBy(s => s.Day)
            .ToDictionary(g => g.Key, g => g.Sum(s => s.Daily));

        var daily = (total.Stats ?? [])
            .Select(s =>
            {
                var events = eventsPerDay.GetValueOrDefault(s.Day);
                return new DayCount(DateOnly.ParseExact(s.Day, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                    Math.Max(0, s.Daily - events), events);
            })
            .OrderBy(d => d.Date)
            .ToList();

        return new VisitorSummary(
            days,
            DateOnly.FromDateTime(start),
            DateOnly.FromDateTime(now),
            Math.Max(0, total.Total - total.TotalEvents), Math.Max(0, previous.Total - previous.TotalEvents),
            total.TotalEvents, previous.TotalEvents,
            daily,
            hits.Hits.Where(h => !h.Event).OrderByDescending(h => h.Count).Take(TopLimit)
                .Select(h => new NamedCount(h.Path, h.Count)).ToList(),
            Named(refs),
            Named(countries),
            GroupEvents(eventRows.Select(h => new NamedCount(h.Path, h.Count))),
            hits.More,
            $"https://{_code}.goatcounter.com",
            now);
    }

    /// <summary>
    /// Events are sent as "name:detail" ("terminal-command:whoami", "project-link:my-app:repo"; see
    /// the frontend's lib/analytics.ts). Grouped by name, both levels most used first.
    /// </summary>
    public static List<EventCount> GroupEvents(IEnumerable<NamedCount> events) =>
        events
            .Select(e =>
            {
                var at = e.Name.IndexOf(':');
                return (Name: at < 0 ? e.Name : e.Name[..at], Detail: at < 0 ? null : e.Name[(at + 1)..], e.Count);
            })
            .GroupBy(e => e.Name)
            .Select(g => new EventCount(g.Key, g.Sum(e => e.Count),
                g.Where(e => !string.IsNullOrEmpty(e.Detail))
                    .GroupBy(e => e.Detail!)
                    .Select(d => new NamedCount(d.Key, d.Sum(e => e.Count)))
                    .OrderByDescending(d => d.Count).ThenBy(d => d.Name, StringComparer.Ordinal)
                    .Take(TopLimit).ToList()))
            .OrderByDescending(e => e.Count).ThenBy(e => e.Name, StringComparer.Ordinal)
            .ToList();

    private static List<NamedCount> Named(StatsResponse r) =>
        (r.Stats ?? []).Select(s => new NamedCount(string.IsNullOrWhiteSpace(s.Name) ? "(unknown)" : s.Name, s.Count)).ToList();

    private static string Range(DateTime start, DateTime end) =>
        $"start={Uri.EscapeDataString(start.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture))}" +
        $"&end={Uri.EscapeDataString(end.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture))}";

    private async Task<T> GetAsync<T>(string path, CancellationToken ct) where T : class
    {
        using var response = await SendAsync(path, ct);
        if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            throw new VisitorStatsUnavailableException(
                "GoatCounter refused the API key (revoked, or missing \"Read statistics\"?): check GoatCounter:ApiKey.");
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
            throw new VisitorStatsUnavailableException("GoatCounter's rate limit was hit; try again in a moment.");
        if (!response.IsSuccessStatusCode)
            throw new VisitorStatsUnavailableException($"GoatCounter answered {(int)response.StatusCode}.");
        return await response.Content.ReadFromJsonAsync<T>(ct)
            ?? throw new VisitorStatsUnavailableException("GoatCounter sent an empty answer.");
    }

    /// <summary>One call in turn; after "too many requests", waits as long as GoatCounter says (≤ 3 s) and tries once more.</summary>
    private async Task<HttpResponseMessage> SendAsync(string path, CancellationToken ct)
    {
        for (var attempt = 1; ; attempt++)
        {
            var response = await SendInTurnAsync(path, ct);
            if (response.StatusCode != HttpStatusCode.TooManyRequests || attempt == 2) return response;
            var wait = response.Headers.TryGetValues("X-Rate-Limit-Reset", out var reset)
                && double.TryParse(reset.FirstOrDefault(), NumberStyles.Float, CultureInfo.InvariantCulture, out var s)
                ? TimeSpan.FromSeconds(Math.Clamp(s, 0, 3))
                : TimeSpan.FromSeconds(1);
            response.Dispose();
            await Task.Delay(wait, ct);
        }
    }

    private async Task<HttpResponseMessage> SendInTurnAsync(string path, CancellationToken ct)
    {
        await Turn.WaitAsync(ct);
        try
        {
            var wait = _lastCall + _gap - DateTime.UtcNow;
            if (wait > TimeSpan.Zero) await Task.Delay(wait, ct);
            try
            {
                return await _http.GetAsync(path, ct);
            }
            catch (HttpRequestException)
            {
                throw new VisitorStatsUnavailableException("Couldn't reach GoatCounter.");
            }
            finally
            {
                _lastCall = DateTime.UtcNow;
            }
        }
        finally
        {
            Turn.Release();
        }
    }

    // --- GoatCounter's JSON (only the fields used) ---
    private record TotalResponse(int Total,
        [property: JsonPropertyName("total_events")] int TotalEvents,
        List<DayStat>? Stats);
    private record DayStat(string Day, int Daily);
    private record HitsResponse(List<HitRow> Hits, bool More);
    private record HitRow(string Path, bool Event, int Count, List<DayStat>? Stats);
    private record StatsResponse(List<NameStat>? Stats);
    private record NameStat(string? Name, int Count);
}
