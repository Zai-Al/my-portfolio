// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using PortfolioApi.Services.GitHub;

namespace PortfolioApi.Tests;

/// <summary>
/// The admin Dashboard's GitHub panel, against a fake GitHub (no network): runs, durations,
/// branches, release, PR checks, failed steps, and plain messages when GitHub can't be used.
/// </summary>
public class GitHubStatusTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public GitHubStatusTests(TestApiFactory factory) => _factory = factory;

    /// <summary>Answers each repo path with a canned reply; anything else is 404.</summary>
    private sealed class FakeGitHub(Dictionary<string, (HttpStatusCode Status, string Json)> replies) : HttpMessageHandler
    {
        public List<string> Asked { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var path = request.RequestUri!.PathAndQuery.Replace("/repos/example/site/", "");
            Asked.Add(path);
            var (status, json) = replies.TryGetValue(path, out var r) ? r : (HttpStatusCode.NotFound, "{}");
            var response = new HttpResponseMessage(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
            if (status == HttpStatusCode.Forbidden) response.Headers.Add("x-ratelimit-remaining", "0");
            return Task.FromResult(response);
        }
    }

    private static GitHubStatus Status(FakeGitHub fake, string? repo = "example/site") =>
        new(new HttpClient(fake), Options.Create(new GitHubOptions { Repository = repo }),
            new ConfigurationBuilder().Build(), new MemoryCache(new MemoryCacheOptions()));

    private const string Runs = """
        {"workflow_runs":[
          {"id":2,"name":"CI","head_branch":"development","display_title":"feat: something","event":"push",
           "status":"completed","conclusion":"failure","created_at":"2026-11-29T10:00:00Z",
           "run_started_at":"2026-11-29T10:00:00Z","updated_at":"2026-11-29T10:04:30Z","html_url":"https://github.com/example/site/actions/runs/2"},
          {"id":1,"name":"Keep alive","head_branch":"main","display_title":"Keep alive","event":"schedule",
           "status":"in_progress","conclusion":null,"created_at":"2026-11-29T09:00:00Z",
           "run_started_at":null,"updated_at":"2026-11-29T09:00:10Z","html_url":"https://github.com/example/site/actions/runs/1"}]}
        """;

    private const string ApiCheckRuns = """
        {"workflow_runs":[
          {"id":3,"name":"API check","head_branch":"main","display_title":"API check","event":"schedule",
           "status":"completed","conclusion":"success","created_at":"2026-11-29T05:23:00Z",
           "run_started_at":"2026-11-29T05:23:00Z","updated_at":"2026-11-29T05:24:00Z","html_url":"https://github.com/example/site/actions/runs/3"}]}
        """;

    private static Dictionary<string, (HttpStatusCode, string)> Healthy() => new()
    {
        ["actions/runs?per_page=15"] = (HttpStatusCode.OK, Runs),
        ["actions/workflows/ci.yml/runs?per_page=20"] = (HttpStatusCode.OK, Runs),
        ["actions/workflows/api-check.yml/runs?per_page=5"] = (HttpStatusCode.OK, ApiCheckRuns),
        ["compare/main...development"] = (HttpStatusCode.OK, """{"ahead_by":3,"behind_by":0}"""),
        ["releases/latest"] = (HttpStatusCode.OK,
            """{"tag_name":"v1.2.3","name":"v1.2.3: things","published_at":"2026-11-28T08:00:00Z","html_url":"https://github.com/example/site/releases/tag/v1.2.3"}"""),
        ["pulls?state=open&per_page=10"] = (HttpStatusCode.OK,
            """[{"number":7,"title":"Bump a package","user":{"login":"dependabot[bot]"},"head":{"sha":"abc"},"created_at":"2026-11-27T00:00:00Z","html_url":"https://github.com/example/site/pull/7"}]"""),
        ["commits/abc/check-runs?per_page=50"] = (HttpStatusCode.OK,
            """{"check_runs":[{"status":"completed","conclusion":"success"},{"status":"completed","conclusion":"failure"}]}"""),
    };

    [Fact]
    public async Task Summary_reads_runs_branches_release_and_pull_requests()
    {
        var summary = await Status(new FakeGitHub(Healthy())).GetSummaryAsync(default);

        var failed = summary.Runs[0];
        Assert.Equal(("CI", "failure", 270), (failed.Workflow, failed.Conclusion, failed.Seconds));
        Assert.Null(summary.Runs[1].Seconds); // still running: no duration yet
        var apiCheck = Assert.Single(summary.ApiCheckRuns);
        Assert.Equal(("API check", "success"), (apiCheck.Workflow, apiCheck.Conclusion));
        Assert.Equal(new BranchState(3, 0), summary.Branches);
        Assert.Equal("v1.2.3", summary.Release!.Tag);
        var pr = Assert.Single(summary.PullRequests);
        Assert.Equal((7, "failing"), (pr.Number, pr.Checks));
    }

    [Fact]
    public async Task No_api_check_runs_yet_is_fine()
    {
        var replies = Healthy();
        replies.Remove("actions/workflows/api-check.yml/runs?per_page=5"); // workflow not added yet: 404

        var summary = await Status(new FakeGitHub(replies)).GetSummaryAsync(default);

        Assert.Empty(summary.ApiCheckRuns);
    }

    [Fact]
    public async Task No_release_yet_is_fine()
    {
        var replies = Healthy();
        replies.Remove("releases/latest"); // GitHub answers 404
        Assert.Null((await Status(new FakeGitHub(replies)).GetSummaryAsync(default)).Release);
    }

    [Fact]
    public async Task Answers_are_kept_for_a_minute_so_reloads_dont_use_up_the_limit()
    {
        var fake = new FakeGitHub(Healthy());
        var status = Status(fake);
        await status.GetSummaryAsync(default);
        var calls = fake.Asked.Count;
        await status.GetSummaryAsync(default);
        Assert.Equal(calls, fake.Asked.Count);
    }

    [Fact]
    public async Task Refresh_within_the_minute_still_doesnt_ask_GitHub_again()
    {
        var fake = new FakeGitHub(Healthy());
        var status = Status(fake);
        await status.GetSummaryAsync(default);
        var calls = fake.Asked.Count;
        await status.GetSummaryAsync(default, waitForFresh: true);
        Assert.Equal(calls, fake.Asked.Count);
    }

    [Fact]
    public async Task A_failed_run_names_the_failed_job_and_step()
    {
        var replies = new Dictionary<string, (HttpStatusCode, string)>
        {
            ["actions/runs/2/jobs"] = (HttpStatusCode.OK, """
                {"jobs":[
                  {"name":"Frontend lint + build","conclusion":"success","steps":[{"name":"Lint","conclusion":"success"}]},
                  {"name":"Backend build + security tests","conclusion":"failure",
                   "steps":[{"name":"Build API","conclusion":"success"},{"name":"Run tests","conclusion":"failure"}]}]}
                """),
        };
        var failed = await Status(new FakeGitHub(replies)).GetFailedStepsAsync(2, default);
        Assert.Equal([new FailedStep("Backend build + security tests", "Run tests")], failed);
    }

    [Fact]
    public async Task A_used_up_limit_says_so_plainly()
    {
        var replies = Healthy();
        replies["actions/runs?per_page=15"] = (HttpStatusCode.Forbidden, "{}");
        var ex = await Assert.ThrowsAsync<GitHubUnavailableException>(
            () => Status(new FakeGitHub(replies)).GetSummaryAsync(default));
        Assert.Contains("hourly limit", ex.Message);
    }

    [Theory]
    [InlineData(new[] { "success", "skipped" }, "passing")]
    [InlineData(new[] { "success", "failure" }, "failing")]
    [InlineData(new string[0], "none")]
    public void Checks_summary(string[] conclusions, string expected) =>
        Assert.Equal(expected, GitHubStatus.ChecksSummary(conclusions.Select(c => new GitHubStatus.CheckRun("completed", c))));

    [Fact]
    public async Task Without_a_repository_the_panel_says_it_isnt_set_up()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", TestApiFactory.Token(TestApiFactory.AdminEmail));
        var body = await client.GetFromJsonAsync<JsonElement>("/api/status/github");
        Assert.False(body.GetProperty("configured").GetBoolean());
    }
}
