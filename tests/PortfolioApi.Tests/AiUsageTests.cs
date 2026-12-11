// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PortfolioApi.Data;
using PortfolioApi.Services.AiUsage;
using PortfolioApi.Services.Gemini;

namespace PortfolioApi.Tests;

/// <summary>
/// Counting the API's own Gemini calls (Gemini doesn't report what's left of the free quota):
/// which kind each call is, the Pacific quota day, the AI guide's "resting" state, the public
/// status endpoint and the admin summary.
/// </summary>
public class AiUsageTests
{
    /// <summary>A clock the test moves by hand.</summary>
    private sealed class Clock(DateTime utc) : TimeProvider
    {
        public DateTime Now { get; set; } = utc;
        public override DateTimeOffset GetUtcNow() => new(Now, TimeSpan.Zero);
    }

    /// <summary>A Gemini that gives every call the same outcome, and counts what it was asked.</summary>
    private sealed class FakeGemini(GeminiOutcome outcome) : IGeminiClient
    {
        public int Calls { get; private set; }

        public Task<GeminiStream> StreamAsync(string s, IReadOnlyList<GeminiTurn> c, CancellationToken ct = default)
        {
            Calls++;
            return Task.FromResult(new GeminiStream(outcome, Chunks()));
        }

        public Task<GeminiText> GenerateJsonAsync(string s, string u, CancellationToken ct = default)
        {
            Calls++;
            return Task.FromResult(new GeminiText(outcome, outcome == GeminiOutcome.Ok ? "{}" : null));
        }

        public Task<GeminiEmbeddings> EmbedAsync(IReadOnlyList<string> t, EmbeddingTask k, CancellationToken ct = default)
        {
            Calls++;
            return Task.FromResult(new GeminiEmbeddings(outcome, []));
        }

        private async IAsyncEnumerable<string> Chunks()
        {
            await Task.CompletedTask;
            if (outcome == GeminiOutcome.Ok) yield return "Hello.";
        }
    }

    // 11 Dec 2026, 12:00 Pacific (winter time, UTC-8).
    private static readonly DateTime Noon = new(2026, 12, 11, 20, 0, 0, DateTimeKind.Utc);

    /// <summary>A fresh API (own database, cache and clock) whose Gemini calls go through the counter.</summary>
    private static (WebApplicationFactoryWithClock App, Clock Clock) Start(FakeGemini gemini, int limit = 0)
    {
        var clock = new Clock(Noon);
        var app = new WebApplicationFactoryWithClock(clock, gemini, limit);
        return (app, clock);
    }

    internal sealed class WebApplicationFactoryWithClock(TimeProvider clock, IGeminiClient gemini, int limit) : TestApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("Ai:DailyQuestionLimit", limit.ToString());
            builder.ConfigureTestServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton(clock);
                s.RemoveAll<IGeminiClient>();
                s.AddScoped<IGeminiClient>(sp => new CountingGeminiClient(gemini, sp.GetRequiredService<AiUsageRecorder>()));
            });
        }

        public AiUsageRecorder Usage => Services.GetRequiredService<AiUsageRecorder>();

        public async Task<List<Models.AiUsage>> RowsAsync()
        {
            using var scope = Services.CreateScope();
            return await scope.ServiceProvider.GetRequiredService<AppDbContext>().AiUsage.AsNoTracking().ToListAsync();
        }

        public HttpClient Admin()
        {
            var client = CreateClient();
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Bearer", Token(AdminEmail));
            return client;
        }
    }

    // --- The quota day ---

    [Theory]
    [InlineData("2026-12-11T07:59:00Z", "2026-12-10", "2026-12-11T08:00:00Z")] // 23:59 Pacific, winter
    [InlineData("2026-12-11T08:00:00Z", "2026-12-11", "2026-12-12T08:00:00Z")] // midnight Pacific
    [InlineData("2026-07-01T06:59:00Z", "2026-06-30", "2026-07-01T07:00:00Z")] // summer time, UTC-7
    [InlineData("2026-03-08T12:00:00Z", "2026-03-08", "2026-03-09T07:00:00Z")] // the day clocks go forward
    public void The_day_and_its_reset_follow_Pacific_time(string utc, string day, string resetsAt)
    {
        var moment = DateTime.Parse(utc, null, System.Globalization.DateTimeStyles.AdjustToUniversal);
        Assert.Equal(DateOnly.Parse(day), QuotaDay.For(moment));
        Assert.Equal(DateTime.Parse(resetsAt, null, System.Globalization.DateTimeStyles.AdjustToUniversal),
            QuotaDay.ResetsAt(moment));
    }

    // --- Counting ---

    [Fact]
    public async Task Each_kind_of_call_is_counted_as_its_own_kind()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.Ok));
        using (app)
        using (var scope = app.Services.CreateScope())
        {
            var gemini = scope.ServiceProvider.GetRequiredService<IGeminiClient>();
            await gemini.StreamAsync("s", [new GeminiTurn("user", "hi")]);
            await gemini.GenerateJsonAsync("s", "u");
            await gemini.EmbedAsync(["q"], EmbeddingTask.Query);
            await gemini.EmbedAsync(["a", "b"], EmbeddingTask.Document);
            await gemini.EmbedAsync([], EmbeddingTask.Document); // no texts: no call, not counted
            using (AiUsageScope.Begin(AiUsageKind.StatusCheck))
            {
                await gemini.GenerateJsonAsync("s", "ping");
                await gemini.EmbedAsync(["q"], EmbeddingTask.Query);
            }

            var rows = (await app.RowsAsync()).ToDictionary(r => r.Kind, r => r.Calls);
            Assert.Equal(new Dictionary<string, int>
            {
                [AiUsageKind.Question] = 1, [AiUsageKind.Translation] = 1, [AiUsageKind.Search] = 1,
                [AiUsageKind.Index] = 1, [AiUsageKind.StatusCheck] = 2,
            }, rows);
            Assert.All(await app.RowsAsync(), r => Assert.Equal(new DateOnly(2026, 12, 11), r.Day));
        }
    }

    [Fact]
    public async Task Outcomes_are_counted_separately_and_no_key_counts_nothing()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.Ok));
        using (app)
        {
            foreach (var outcome in new[] { GeminiOutcome.Ok, GeminiOutcome.Ok, GeminiOutcome.QuotaExceeded,
                         GeminiOutcome.Busy, GeminiOutcome.Failed, GeminiOutcome.NotConfigured })
                await app.Usage.RecordAsync(AiUsageKind.Question, outcome);

            var row = Assert.Single(await app.RowsAsync());
            Assert.Equal((5, 2, 1, 1), (row.Calls, row.Answered, row.QuotaHits, row.Busy));
        }
    }

    [Fact]
    public async Task A_new_quota_day_starts_a_new_row()
    {
        var (app, clock) = Start(new FakeGemini(GeminiOutcome.Ok));
        using (app)
        {
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            clock.Now = new DateTime(2026, 12, 12, 8, 0, 0, DateTimeKind.Utc); // midnight Pacific
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);

            var days = (await app.RowsAsync()).Select(r => r.Day).Order().ToList();
            Assert.Equal([new DateOnly(2026, 12, 11), new DateOnly(2026, 12, 12)], days);
        }
    }

    // --- Resting ---

    [Fact]
    public async Task The_guide_rests_when_the_daily_limit_is_reached_until_the_reset()
    {
        var (app, clock) = Start(new FakeGemini(GeminiOutcome.Ok), limit: 2);
        using (app)
        {
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            Assert.True((await app.Usage.GetStatusAsync(default)).Available);

            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            var status = await app.Usage.GetStatusAsync(default);
            Assert.Equal((false, "limit", 2, 2), (status.Available, status.Reason, status.Questions, status.Limit));
            Assert.Equal(new DateTime(2026, 12, 12, 8, 0, 0, DateTimeKind.Utc), status.ResetsAt);

            clock.Now = status.ResetsAt;
            await app.Usage.RecordAsync(AiUsageKind.Search, GeminiOutcome.Ok); // clears the 30 s cache
            Assert.True((await app.Usage.GetStatusAsync(default)).Available);
        }
    }

    [Fact]
    public async Task The_guide_rests_after_Gemini_says_the_quota_is_used_up_until_something_is_answered()
    {
        var (app, clock) = Start(new FakeGemini(GeminiOutcome.Ok));
        using (app)
        {
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            clock.Now = Noon.AddMinutes(1);
            await app.Usage.RecordAsync(AiUsageKind.Translation, GeminiOutcome.QuotaExceeded);
            Assert.Equal("quota", (await app.Usage.GetStatusAsync(default)).Reason);

            // The embedding model has its own quota: a search working doesn't mean answers do.
            clock.Now = Noon.AddMinutes(2);
            await app.Usage.RecordAsync(AiUsageKind.Search, GeminiOutcome.Ok);
            Assert.False((await app.Usage.GetStatusAsync(default)).Available);

            clock.Now = Noon.AddMinutes(3);
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            Assert.True((await app.Usage.GetStatusAsync(default)).Available);
        }
    }

    [Fact]
    public async Task Without_a_limit_many_questions_are_fine()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.Ok));
        using (app)
        {
            for (var i = 0; i < 5; i++) await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            var status = await app.Usage.GetStatusAsync(default);
            Assert.Equal((true, (int?)null, 5), (status.Available, status.Limit, status.Questions));
        }
    }

    // --- Endpoints ---

    [Fact]
    public async Task The_public_status_says_only_yes_or_no_and_when_it_resets()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.Ok), limit: 1);
        using (app)
        {
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);

            var body = await app.CreateClient().GetFromJsonAsync<JsonElement>("/api/ask/status");

            Assert.Equal(["available", "resetsAt"], body.EnumerateObject().Select(p => p.Name).Order());
            Assert.False(body.GetProperty("available").GetBoolean());
            Assert.Equal(new DateTime(2026, 12, 12, 8, 0, 0, DateTimeKind.Utc),
                body.GetProperty("resetsAt").GetDateTime().ToUniversalTime());
        }
    }

    [Fact]
    public async Task A_question_while_resting_gets_the_resting_answer_without_calling_Gemini()
    {
        var gemini = new FakeGemini(GeminiOutcome.Ok);
        var (app, _) = Start(gemini, limit: 1);
        using (app)
        {
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);

            var response = await app.CreateClient().PostAsJsonAsync("/api/ask", new { question = "Hi?", locale = "ar" });

            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("resting", body.GetProperty("reason").GetString());
            Assert.True(body.TryGetProperty("resetsAt", out _));
            Assert.Contains("استراحة", body.GetProperty("message").GetString()); // in the page's language
            Assert.Equal(0, gemini.Calls);
        }
    }

    [Fact]
    public async Task A_quota_answer_mid_chat_says_resting_and_the_next_status_agrees()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.QuotaExceeded));
        using (app)
        {
            var response = await app.CreateClient().PostAsJsonAsync("/api/ask", new { question = "Hi?" });

            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("resting", body.GetProperty("reason").GetString());
            var status = await app.CreateClient().GetFromJsonAsync<JsonElement>("/api/ask/status");
            Assert.False(status.GetProperty("available").GetBoolean());
        }
    }

    [Fact]
    public async Task A_busy_answer_is_not_resting()
    {
        var (app, _) = Start(new FakeGemini(GeminiOutcome.Busy));
        using (app)
        {
            var response = await app.CreateClient().PostAsJsonAsync("/api/ask", new { question = "Hi?" });

            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.False(body.TryGetProperty("reason", out _));
        }
    }

    [Fact]
    public async Task The_admin_summary_has_today_per_kind_and_30_days_of_questions()
    {
        var (app, clock) = Start(new FakeGemini(GeminiOutcome.Ok), limit: 250);
        using (app)
        {
            clock.Now = Noon.AddDays(-3);
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.QuotaExceeded);
            clock.Now = Noon;
            await app.Usage.RecordAsync(AiUsageKind.Question, GeminiOutcome.Ok);
            await app.Usage.RecordAsync(AiUsageKind.Translation, GeminiOutcome.Busy);

            var body = await app.Admin().GetFromJsonAsync<JsonElement>("/api/status/ai-usage");

            var status = body.GetProperty("status");
            Assert.Equal((1, 250), (status.GetProperty("questions").GetInt32(), status.GetProperty("limit").GetInt32()));
            var kinds = body.GetProperty("kinds").EnumerateArray().ToList();
            Assert.Equal(AiUsageKind.All, kinds.Select(k => k.GetProperty("kind").GetString()));
            Assert.Equal(1, kinds[1].GetProperty("busy").GetInt32());
            var days = body.GetProperty("days").EnumerateArray().ToList();
            Assert.Equal(AiUsageRecorder.ChartDays, days.Count);
            Assert.Equal("2026-12-11", days[^1].GetProperty("day").GetString());
            Assert.Equal(1, days[^1].GetProperty("answered").GetInt32());
            Assert.Equal(1, days[^4].GetProperty("quotaHits").GetInt32());
        }
    }
}
