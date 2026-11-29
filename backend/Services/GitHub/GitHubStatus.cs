// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace PortfolioApi.Services.GitHub;

/// <summary>GitHub settings: a read-only token (public repositories only) and which repo to read.</summary>
public class GitHubOptions
{
    public const string Section = "GitHub";
    /// <summary>Optional. Without it GitHub allows 60 requests an hour per IP; with it, 5,000.</summary>
    public string? Token { get; set; }
    /// <summary>"owner/name". Falls back to RENDER_GIT_REPO_SLUG, which Render sets.</summary>
    public string? Repository { get; set; }
}

// --- What the admin Dashboard shows ---
public record WorkflowRun(long Id, string Workflow, string Branch, string Title, string Trigger,
    string Status, string? Conclusion, DateTime StartedAt, int? Seconds, string Url);
public record BranchState(int DevelopmentAheadBy, int DevelopmentBehindBy);
public record LatestRelease(string Tag, string Name, DateTime PublishedAt, string Url);
public record OpenPullRequest(int Number, string Title, string Author, DateTime OpenedAt, string Checks, string Url);
public record GitHubSummary(string Repository, IReadOnlyList<WorkflowRun> Runs, IReadOnlyList<WorkflowRun> CiRuns,
    BranchState? Branches, LatestRelease? Release, IReadOnlyList<OpenPullRequest> PullRequests, DateTime FetchedAt);
public record FailedStep(string Job, string Step);

/// <summary>GitHub didn't answer usefully (down, rate limit, bad token). The message is for the admin.</summary>
public class GitHubUnavailableException(string message) : Exception(message);

/// <summary>
/// Reads the repo's CI and merge state from GitHub's REST API for the admin Dashboard. Read
/// only. GitHub is asked at most once a minute, so reloading the admin can't use up its limit.
/// The last answer is shown at once (it carries when it was fetched) and refreshed in the
/// background once it is over a minute old; "refresh" waits for a new one.
/// </summary>
public class GitHubStatus
{
    public static readonly TimeSpan CacheFor = TimeSpan.FromMinutes(1);
    /// <summary>The CI workflow's file, for the chart of its recent runs.</summary>
    public const string CiWorkflowFile = "ci.yml";

    private readonly HttpClient _http;
    private readonly IMemoryCache _cache;
    private readonly string? _repository;

    public GitHubStatus(HttpClient http, IOptions<GitHubOptions> options, IConfiguration config, IMemoryCache cache)
    {
        _http = http;
        _cache = cache;
        _repository = options.Value.Repository ?? config["RENDER_GIT_REPO_SLUG"];
        _http.BaseAddress ??= new Uri("https://api.github.com/");
        _http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        _http.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("portfolio-status/1.0");
        if (!string.IsNullOrWhiteSpace(options.Value.Token))
            _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.Token);
    }

    public bool Configured => !string.IsNullOrWhiteSpace(_repository);

    private const string SummaryKey = "github-summary";
    private record CachedSummary(GitHubSummary Summary, DateTime At);
    private static int _refreshing; // 1 while a background refresh runs (one at a time)

    /// <param name="waitForFresh">"refresh": wait for a new answer if the last is over a minute old.</param>
    public async Task<GitHubSummary> GetSummaryAsync(CancellationToken ct, bool waitForFresh = false)
    {
        if (_cache.TryGetValue(SummaryKey, out CachedSummary? cached) && cached is not null)
        {
            var stale = DateTime.UtcNow - cached.At > CacheFor;
            if (!stale) return cached.Summary;
            if (waitForFresh) return await RefreshAsync(ct);
            if (Interlocked.CompareExchange(ref _refreshing, 1, 0) == 0)
                _ = Task.Run(async () =>
                {
                    try { await RefreshAsync(CancellationToken.None); }
                    catch (GitHubUnavailableException) { } // keep showing the last answer
                    finally { Volatile.Write(ref _refreshing, 0); }
                });
            return cached.Summary;
        }
        return await RefreshAsync(ct);
    }

    private async Task<GitHubSummary> RefreshAsync(CancellationToken ct)
    {
        var summary = await LoadSummaryAsync(ct);
        _cache.Set(SummaryKey, new CachedSummary(summary, DateTime.UtcNow), TimeSpan.FromHours(1));
        return summary;
    }

    /// <summary>For a failed run: which jobs failed and at which step.</summary>
    public Task<List<FailedStep>> GetFailedStepsAsync(long runId, CancellationToken ct) =>
        _cache.GetOrCreateAsync($"github-run-{runId}", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CacheFor;
            var jobs = await GetAsync<JobsResponse>($"actions/runs/{runId}/jobs", ct);
            return (jobs?.Jobs ?? [])
                .Where(j => j.Conclusion is "failure" or "timed_out" or "cancelled")
                .SelectMany(j =>
                {
                    var steps = (j.Steps ?? []).Where(s => s.Conclusion is "failure" or "timed_out" or "cancelled").ToList();
                    return steps.Count > 0
                        ? steps.Select(s => new FailedStep(j.Name, s.Name))
                        : [new FailedStep(j.Name, j.Conclusion ?? "failed")];
                })
                .ToList();
        })!;

    private async Task<GitHubSummary> LoadSummaryAsync(CancellationToken ct)
    {
        // Independent calls, side by side.
        var runs = GetAsync<RunsResponse>("actions/runs?per_page=15", ct);
        var ciRuns = GetAsync<RunsResponse>($"actions/workflows/{CiWorkflowFile}/runs?per_page=20", ct);
        var compare = GetAsync<CompareResponse>("compare/main...development", ct);
        var release = GetAsync<ReleaseResponse>("releases/latest", ct);
        var pulls = LoadPullRequestsAsync(ct); // its checks start as soon as the PR list is in
        await Task.WhenAll(runs, ciRuns, compare, release, pulls);

        var c = await compare;
        var r = await release;
        return new GitHubSummary(
            _repository!,
            ((await runs)?.WorkflowRuns ?? []).Select(ToRun).ToList(),
            ((await ciRuns)?.WorkflowRuns ?? []).Select(ToRun).ToList(),
            c is null ? null : new BranchState(c.AheadBy, c.BehindBy),
            r is null ? null : new LatestRelease(r.TagName, r.Name ?? r.TagName, r.PublishedAt, r.HtmlUrl),
            await pulls,
            DateTime.UtcNow);
    }

    /// <summary>Open PRs, each with its checks (fetched side by side; one by one took ~0.7 s each).</summary>
    private async Task<List<OpenPullRequest>> LoadPullRequestsAsync(CancellationToken ct)
    {
        var list = await GetAsync<List<PullResponse>>("pulls?state=open&per_page=10", ct) ?? [];
        return (await Task.WhenAll(list.Select(async pr =>
        {
            var checks = await GetAsync<CheckRunsResponse>($"commits/{pr.Head.Sha}/check-runs?per_page=50", ct);
            return new OpenPullRequest(pr.Number, pr.Title, pr.User.Login, pr.CreatedAt,
                ChecksSummary(checks?.CheckRuns ?? []), pr.HtmlUrl);
        }))).ToList();
    }

    /// <summary>"passing", "failing", "pending" or "none", from a commit's check runs.</summary>
    public static string ChecksSummary(IEnumerable<CheckRun> runs)
    {
        var list = runs.ToList();
        if (list.Count == 0) return "none";
        if (list.Any(r => r.Conclusion is "failure" or "timed_out" or "cancelled" or "action_required")) return "failing";
        if (list.Any(r => r.Status != "completed")) return "pending";
        return "passing";
    }

    private static WorkflowRun ToRun(RunResponse r)
    {
        var started = r.RunStartedAt ?? r.CreatedAt;
        int? seconds = r.Status == "completed" ? (int)Math.Max(0, (r.UpdatedAt - started).TotalSeconds) : null;
        return new WorkflowRun(r.Id, r.Name, r.HeadBranch ?? "", r.DisplayTitle, r.Event, r.Status, r.Conclusion,
            started, seconds, r.HtmlUrl);
    }

    /// <summary>GET a repo path; null for 404 (e.g. no release yet); throws GitHubUnavailableException otherwise.</summary>
    private async Task<T?> GetAsync<T>(string path, CancellationToken ct) where T : class
    {
        if (!Configured) throw new GitHubUnavailableException("No repository set (GitHub:Repository).");
        HttpResponseMessage response;
        try
        {
            response = await _http.GetAsync($"repos/{_repository}/{path}", ct);
        }
        catch (HttpRequestException)
        {
            throw new GitHubUnavailableException("Couldn't reach GitHub.");
        }
        using (response)
        {
            if (response.StatusCode == HttpStatusCode.NotFound) return null;
            if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests
                && response.Headers.TryGetValues("x-ratelimit-remaining", out var left) && left.FirstOrDefault() == "0")
                throw new GitHubUnavailableException("GitHub's hourly limit is used up; add or check GitHub:Token.");
            if (response.StatusCode == HttpStatusCode.Unauthorized)
                throw new GitHubUnavailableException("GitHub rejected the token (expired or revoked?): check GitHub:Token.");
            if (!response.IsSuccessStatusCode)
                throw new GitHubUnavailableException($"GitHub answered {(int)response.StatusCode}.");
            return await response.Content.ReadFromJsonAsync<T>(ct);
        }
    }

    // --- GitHub's JSON (only the fields used) ---
    private record RunsResponse([property: JsonPropertyName("workflow_runs")] List<RunResponse> WorkflowRuns);
    private record RunResponse(
        long Id, string Name,
        [property: JsonPropertyName("head_branch")] string? HeadBranch,
        [property: JsonPropertyName("display_title")] string DisplayTitle,
        string Event, string Status, string? Conclusion,
        [property: JsonPropertyName("created_at")] DateTime CreatedAt,
        [property: JsonPropertyName("run_started_at")] DateTime? RunStartedAt,
        [property: JsonPropertyName("updated_at")] DateTime UpdatedAt,
        [property: JsonPropertyName("html_url")] string HtmlUrl);
    private record JobsResponse(List<JobResponse> Jobs);
    private record JobResponse(string Name, string? Conclusion, List<StepResponse>? Steps);
    private record StepResponse(string Name, string? Conclusion);
    private record CompareResponse(
        [property: JsonPropertyName("ahead_by")] int AheadBy,
        [property: JsonPropertyName("behind_by")] int BehindBy);
    private record ReleaseResponse(
        [property: JsonPropertyName("tag_name")] string TagName, string? Name,
        [property: JsonPropertyName("published_at")] DateTime PublishedAt,
        [property: JsonPropertyName("html_url")] string HtmlUrl);
    private record PullResponse(int Number, string Title, PullUser User, PullHead Head,
        [property: JsonPropertyName("created_at")] DateTime CreatedAt,
        [property: JsonPropertyName("html_url")] string HtmlUrl);
    private record PullUser(string Login);
    private record PullHead(string Sha);
    private record CheckRunsResponse([property: JsonPropertyName("check_runs")] List<CheckRun> CheckRuns);
    public record CheckRun(string Status, string? Conclusion);
}
