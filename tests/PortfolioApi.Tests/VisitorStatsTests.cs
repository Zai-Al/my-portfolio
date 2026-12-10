// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using PortfolioApi.Services.Visitors;

namespace PortfolioApi.Tests;

/// <summary>
/// The admin Dashboard's Visitors panel, against a fake GoatCounter (no network): totals against
/// the previous period, visitors per day without events, pages, referrers, countries, grouped
/// events, the date range asked for, and plain messages when GoatCounter can't be used.
/// </summary>
public class VisitorStatsTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public VisitorStatsTests(TestApiFactory factory) => _factory = factory;

    /// <summary>"Now" for every test: 10 Dec 2026, 14:20 UTC.</summary>
    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 12, 10, 14, 20, 0, TimeSpan.Zero);
    }

    /// <summary>Answers by path (e.g. "stats/total"), and by start date for the two totals.</summary>
    private sealed class FakeGoatCounter(Func<string, (HttpStatusCode, string)> reply) : HttpMessageHandler
    {
        public List<string> Asked { get; } = [];
        public string? Auth { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var asked = Uri.UnescapeDataString(request.RequestUri!.PathAndQuery.Replace("/api/v0/", ""));
            Asked.Add(asked);
            Auth = request.Headers.Authorization?.ToString();
            var (status, json) = reply(asked);
            var response = new HttpResponseMessage(status)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json"),
            };
            if (status == HttpStatusCode.TooManyRequests) response.Headers.Add("X-Rate-Limit-Reset", "0");
            return Task.FromResult(response);
        }
    }

    private static (HttpStatusCode, string) Healthy(string asked) => asked switch
    {
        _ when asked.StartsWith("stats/total?start=2026-12-04") => (HttpStatusCode.OK, """
            {"total":12,"total_events":5,"stats":[
              {"day":"2026-12-09","daily":4},{"day":"2026-12-10","daily":8}]}
            """),
        _ when asked.StartsWith("stats/total?start=2026-11-27") => (HttpStatusCode.OK,
            """{"total":3,"total_events":1,"stats":[]}"""),
        _ when asked.StartsWith("stats/hits") => (HttpStatusCode.OK, """
            {"more":false,"hits":[
              {"path":"/","event":false,"count":6,"stats":[{"day":"2026-12-10","daily":6}]},
              {"path":"/projects/demo","event":false,"count":2,"stats":[]},
              {"path":"terminal-command:whoami","event":true,"count":2,"stats":[{"day":"2026-12-10","daily":2}]},
              {"path":"terminal-command:ls","event":true,"count":1,"stats":[{"day":"2026-12-09","daily":1}]},
              {"path":"ai-question","event":true,"count":2,"stats":[{"day":"2026-12-10","daily":2}]}]}
            """),
        _ when asked.StartsWith("stats/toprefs") => (HttpStatusCode.OK,
            """{"stats":[{"name":"linkedin.com","count":3},{"name":"","count":1}]}"""),
        _ when asked.StartsWith("stats/locations") => (HttpStatusCode.OK,
            """{"stats":[{"name":"Bahrain","count":7}]}"""),
        _ => (HttpStatusCode.NotFound, """{"error":"not found"}"""),
    };

    private static VisitorStats Stats(FakeGoatCounter fake, string? code = "my-site", string? key = "secret") =>
        new(new HttpClient(fake), Options.Create(new GoatCounterOptions { Code = code, ApiKey = key }),
            new MemoryCache(new MemoryCacheOptions()), new FixedClock(), gap: TimeSpan.Zero);

    [Fact]
    public async Task Summary_reads_totals_days_pages_referrers_countries_and_events()
    {
        var fake = new FakeGoatCounter(Healthy);
        var s = await Stats(fake).GetSummaryAsync(7, default);

        Assert.Equal((7, 5, 2, 1), (s.Visitors, s.Events, s.PreviousVisitors, s.PreviousEvents));
        Assert.Equal((new DateOnly(2026, 12, 4), new DateOnly(2026, 12, 10)), (s.From, s.To));
        // Each day's events are taken out of its visitors.
        Assert.Equal(
            [new DayCount(new(2026, 12, 9), 3, 1), new DayCount(new(2026, 12, 10), 4, 4)],
            s.Daily);
        Assert.Equal(["/", "/projects/demo"], s.Pages.Select(p => p.Name));
        Assert.Equal([new NamedCount("linkedin.com", 3), new NamedCount("(unknown)", 1)], s.Referrers);
        Assert.Equal("Bahrain", Assert.Single(s.Countries).Name);
        Assert.Equal("https://my-site.goatcounter.com", s.DashboardUrl);
        Assert.False(s.Partial);

        var terminal = s.EventCounts[0];
        Assert.Equal(("terminal-command", 3), (terminal.Name, terminal.Count));
        Assert.Equal([new NamedCount("whoami", 2), new NamedCount("ls", 1)], terminal.Details);
        Assert.Equal(("ai-question", 2), (s.EventCounts[1].Name, s.EventCounts[1].Count));
        Assert.Empty(s.EventCounts[1].Details);
    }

    [Fact]
    public async Task Asks_for_whole_days_up_to_the_end_of_this_hour_with_the_key()
    {
        var fake = new FakeGoatCounter(Healthy);
        await Stats(fake).GetSummaryAsync(7, default);

        Assert.Equal("stats/total?start=2026-12-04T00:00:00Z&end=2026-12-10T15:00:00Z", fake.Asked[0]);
        Assert.Equal("stats/total?start=2026-11-27T00:00:00Z&end=2026-12-04T00:00:00Z", fake.Asked[1]);
        Assert.Equal("Bearer secret", fake.Auth);
    }

    [Fact]
    public async Task Answers_are_reused_so_reloads_stay_under_the_limit()
    {
        var fake = new FakeGoatCounter(Healthy);
        var stats = Stats(fake);
        await stats.GetSummaryAsync(7, default);
        var calls = fake.Asked.Count;
        await stats.GetSummaryAsync(7, default, waitForFresh: true);
        Assert.Equal(calls, fake.Asked.Count);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized, "API key")]
    [InlineData(HttpStatusCode.Forbidden, "API key")]
    [InlineData(HttpStatusCode.TooManyRequests, "rate limit")]
    [InlineData(HttpStatusCode.InternalServerError, "500")]
    public async Task Problems_are_explained_plainly(HttpStatusCode status, string expected)
    {
        var ex = await Assert.ThrowsAsync<VisitorStatsUnavailableException>(
            () => Stats(new FakeGoatCounter(_ => (status, "{}"))).GetSummaryAsync(7, default));
        Assert.Contains(expected, ex.Message);
    }

    [Fact]
    public async Task After_too_many_requests_it_waits_and_tries_once_more()
    {
        var first = true;
        var fake = new FakeGoatCounter(asked =>
        {
            if (first) { first = false; return (HttpStatusCode.TooManyRequests, "{}"); }
            return Healthy(asked);
        });
        var s = await Stats(fake).GetSummaryAsync(7, default);
        Assert.Equal(7, s.Visitors);
        Assert.Equal(fake.Asked[0], fake.Asked[1]); // the same call, asked again
    }

    [Fact]
    public async Task Callers_at_the_same_moment_share_one_load()
    {
        var fake = new FakeGoatCounter(Healthy);
        var stats = Stats(fake);
        await Task.WhenAll(stats.GetSummaryAsync(7, default), stats.GetSummaryAsync(7, default));
        Assert.Equal(5, fake.Asked.Count); // one load: 5 calls, not 10
    }

    [Fact]
    public async Task Calls_are_spaced_out_for_the_rate_limit()
    {
        var stats = new VisitorStats(new HttpClient(new FakeGoatCounter(Healthy)),
            Options.Create(new GoatCounterOptions { Code = "my-site", ApiKey = "secret" }),
            new MemoryCache(new MemoryCacheOptions()), new FixedClock(), gap: TimeSpan.FromMilliseconds(100));
        var timer = System.Diagnostics.Stopwatch.StartNew();
        await stats.GetSummaryAsync(7, default);
        Assert.True(timer.Elapsed >= TimeSpan.FromMilliseconds(350), $"took {timer.Elapsed}"); // 4 gaps
    }

    [Theory]
    [InlineData(null, "secret")]
    [InlineData("my-site", null)]
    [InlineData("evil.com/x?", "secret")] // never put an odd code into a host name
    public void Needs_a_plain_code_and_a_key(string? code, string? key) =>
        Assert.False(Stats(new FakeGoatCounter(Healthy), code, key).Configured);

    [Fact]
    public void Events_without_a_detail_and_with_colons_in_the_detail_group_correctly()
    {
        var grouped = VisitorStats.GroupEvents([
            new("project-link:my-app:repo", 2),
            new("project-link:my-app:demo", 1),
            new("cv-download:terminal", 1),
        ]);
        Assert.Equal(("project-link", 3), (grouped[0].Name, grouped[0].Count));
        Assert.Equal(["my-app:repo", "my-app:demo"], grouped[0].Details.Select(d => d.Name));
    }

    private HttpClient Admin()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", TestApiFactory.Token(TestApiFactory.AdminEmail));
        return client;
    }

    [Fact]
    public async Task Without_GoatCounter_settings_the_panel_says_it_isnt_set_up()
    {
        var body = await Admin().GetFromJsonAsync<JsonElement>("/api/status/visitors?days=7");
        Assert.False(body.GetProperty("configured").GetBoolean());
    }

    [Fact]
    public async Task Only_7_30_or_90_days()
    {
        var response = await Admin().GetAsync("/api/status/visitors?days=365");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
