// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using PortfolioApi.Data;
using PortfolioApi.Services.Gemini;

namespace PortfolioApi.Services.AiUsage;

/// <summary>Is the AI guide answering? Reason is "limit" (our daily limit) or "quota" (Gemini said so).</summary>
public record AiGuideStatus(bool Available, DateTime ResetsAt, string? Reason, int Questions, int? Limit);

/// <summary>One kind's numbers for one day.</summary>
public record AiUsageCounts(string Kind, int Calls, int Answered, int QuotaHits, int Busy);

/// <summary>Visitor questions on one day, for the admin's chart.</summary>
public record AiUsageDay(DateOnly Day, int Answered, int QuotaHits, int Busy, int Failed);

/// <summary>The admin's AI guide tab: today, per kind, and the last days.</summary>
public record AiUsageSummary(AiGuideStatus Status, DateOnly Today, IReadOnlyList<AiUsageCounts> Kinds,
    IReadOnlyList<AiUsageDay> Days);

/// <summary>
/// Counts the API's Gemini calls per quota day and kind (the AiUsage table), and works out
/// whether the AI guide is "resting": today's questions reached Ai:DailyQuestionLimit, or the
/// answer models' last word today was "quota used up". Both reset at midnight Pacific time.
/// Kept in the database, so a restart (Render sleeps when idle) doesn't forget it.
/// </summary>
public class AiUsageRecorder
{
    public const int ChartDays = 30;
    private const string StatusKey = "ai-guide-status";
    private static readonly TimeSpan StatusCacheFor = TimeSpan.FromSeconds(30);

    private readonly IServiceScopeFactory _scopes;
    private readonly IMemoryCache _cache;
    private readonly TimeProvider _time;
    private readonly AiOptions _options;
    private readonly ILogger<AiUsageRecorder> _logger;
    // One write at a time in this copy of the API, so two calls can't both read the old count.
    private readonly SemaphoreSlim _write = new(1, 1);

    public AiUsageRecorder(IServiceScopeFactory scopes, IMemoryCache cache, TimeProvider time,
        IOptions<AiOptions> options, ILogger<AiUsageRecorder> logger)
    {
        _scopes = scopes;
        _cache = cache;
        _time = time;
        _options = options.Value;
        _logger = logger;
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    /// <summary>
    /// Counts one call. Never throws: counting must not break the call it counts. Nothing is
    /// counted without an API key (no call was made).
    /// </summary>
    public async Task RecordAsync(string kind, GeminiOutcome outcome)
    {
        if (outcome == GeminiOutcome.NotConfigured) return;
        var now = Now;
        var day = QuotaDay.For(now);

        await _write.WaitAsync();
        try
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.AiUsage.FirstOrDefaultAsync(u => u.Day == day && u.Kind == kind);
            if (row is null)
            {
                row = new Models.AiUsage { Day = day, Kind = kind };
                db.AiUsage.Add(row);
            }
            row.Calls++;
            switch (outcome)
            {
                case GeminiOutcome.Ok:
                    row.Answered++;
                    row.LastAnsweredAt = now;
                    break;
                case GeminiOutcome.QuotaExceeded:
                    row.QuotaHits++;
                    row.LastQuotaHitAt = now;
                    break;
                case GeminiOutcome.Busy:
                    row.Busy++;
                    break;
            }
            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Couldn't count a Gemini {Kind} call", kind);
        }
        finally
        {
            _write.Release();
            _cache.Remove(StatusKey);
        }
    }

    /// <summary>
    /// The AI guide's state now (kept 30 s; a new count clears it). If the counts can't be read,
    /// the guide stays available: Gemini still says when the quota is really used up.
    /// </summary>
    public async Task<AiGuideStatus> GetStatusAsync(CancellationToken ct)
    {
        if (_cache.TryGetValue(StatusKey, out AiGuideStatus? cached) && cached is not null) return cached;
        try
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var status = await LoadStatusAsync(db, ct);
            _cache.Set(StatusKey, status, StatusCacheFor);
            return status;
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Couldn't read today's AI usage; the AI guide stays available");
            return new AiGuideStatus(true, QuotaDay.ResetsAt(Now), null, 0, null);
        }
    }

    /// <summary>Everything the admin's AI guide tab shows.</summary>
    public async Task<AiUsageSummary> GetSummaryAsync(CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var status = await LoadStatusAsync(db, ct);
        var today = QuotaDay.For(Now);
        var from = today.AddDays(-(ChartDays - 1));

        var rows = await db.AiUsage.AsNoTracking().Where(u => u.Day >= from).ToListAsync(ct);
        var kinds = AiUsageKind.All
            .Select(k => rows.FirstOrDefault(r => r.Day == today && r.Kind == k) is { } r
                ? new AiUsageCounts(k, r.Calls, r.Answered, r.QuotaHits, r.Busy)
                : new AiUsageCounts(k, 0, 0, 0, 0))
            .ToList();
        var questions = rows.Where(r => r.Kind == AiUsageKind.Question).ToDictionary(r => r.Day);
        var days = Enumerable.Range(0, ChartDays)
            .Select(i => from.AddDays(i))
            .Select(d => questions.TryGetValue(d, out var r)
                ? new AiUsageDay(d, r.Answered, r.QuotaHits, r.Busy, r.Calls - r.Answered - r.QuotaHits - r.Busy)
                : new AiUsageDay(d, 0, 0, 0, 0))
            .ToList();
        return new AiUsageSummary(status, today, kinds, days);
    }

    private async Task<AiGuideStatus> LoadStatusAsync(AppDbContext db, CancellationToken ct)
    {
        var now = Now;
        var today = QuotaDay.For(now);
        var resetsAt = QuotaDay.ResetsAt(now);
        var rows = await db.AiUsage.AsNoTracking()
            .Where(u => u.Day == today && AiUsageKind.AnswerModels.Contains(u.Kind))
            .ToListAsync(ct);

        var questions = rows.FirstOrDefault(r => r.Kind == AiUsageKind.Question)?.Calls ?? 0;
        int? limit = _options.DailyQuestionLimit > 0 ? _options.DailyQuestionLimit : null;

        // Gemini said "used up" and nothing was answered since: it stays used up until the reset.
        var lastQuotaHit = rows.Max(r => r.LastQuotaHitAt);
        var lastAnswer = rows.Max(r => r.LastAnsweredAt);
        var quotaUsedUp = lastQuotaHit is not null && (lastAnswer is null || lastQuotaHit > lastAnswer);

        var reason = limit is not null && questions >= limit ? "limit" : quotaUsedUp ? "quota" : null;
        return new AiGuideStatus(reason is null, resetsAt, reason, questions, limit);
    }
}
