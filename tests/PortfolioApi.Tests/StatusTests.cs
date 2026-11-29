// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace PortfolioApi.Tests;

/// <summary>
/// The admin Status page: version and counts, the list of live checks, running one, and a
/// failed check landing in the System log. (Admin-only is covered in AuthorizationTests.)
/// </summary>
public class StatusTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public StatusTests(TestApiFactory factory) => _factory = factory;

    private HttpClient Admin()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", TestApiFactory.Token(TestApiFactory.AdminEmail));
        return client;
    }

    private async Task<JsonElement> Run(string id)
    {
        var response = await Admin().PostAsync($"/api/status/checks/{id}", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    [Fact]
    public async Task Status_shows_where_it_runs_the_counts_and_every_check()
    {
        var status = await Admin().GetFromJsonAsync<JsonElement>("/api/status");

        Assert.Equal("testing", status.GetProperty("origin").GetString()); // the environment name
        Assert.True(status.GetProperty("counts").TryGetProperty("openProblems", out _));
        Assert.True(status.GetProperty("counts").TryGetProperty("unreadMessages", out _));
        var ids = status.GetProperty("checks").EnumerateArray().Select(c => c.GetProperty("id").GetString());
        Assert.Equal(["database", "gemini", "ai-search", "turnstile", "system-log"], ids);
    }

    [Fact]
    public async Task A_check_reports_status_detail_and_time()
    {
        var result = await Run("database");

        Assert.Equal("ok", result.GetProperty("status").GetString());
        Assert.False(string.IsNullOrEmpty(result.GetProperty("detail").GetString()));
        Assert.True(result.GetProperty("ms").GetInt64() >= 0);
    }

    [Fact]
    public async Task Turnstile_check_uses_the_verifier()
    {
        // The test factory's fake Turnstile accepts the secret.
        Assert.Equal("ok", (await Run("turnstile")).GetProperty("status").GetString());
    }

    [Fact]
    public async Task An_unknown_check_is_404()
    {
        var response = await Admin().PostAsync("/api/status/checks/nope", null);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task A_failed_check_and_the_test_warning_show_up_in_the_System_log()
    {
        // Tests have no Gemini key, so the Gemini check fails and says why.
        var gemini = await Run("gemini");
        Assert.Equal("fail", gemini.GetProperty("status").GetString());
        Assert.Contains("API key", gemini.GetProperty("detail").GetString());
        Assert.Equal("ok", (await Run("system-log")).GetProperty("status").GetString());

        // The writer saves in the background; give it a moment.
        string[] messages = [];
        for (var i = 0; i < 50; i++)
        {
            await Task.Delay(100);
            var log = await Admin().GetFromJsonAsync<JsonElement>("/api/system-log");
            messages = log.EnumerateArray().Select(e => e.GetProperty("message").GetString()!).ToArray();
            if (messages.Any(m => m.StartsWith("Status check gemini failed")) &&
                messages.Any(m => m.StartsWith("Test warning from the Status page"))) break;
        }
        Assert.Contains(messages, m => m.StartsWith("Status check gemini failed"));
        Assert.Contains(messages, m => m.StartsWith("Test warning from the Status page"));
    }
}
