// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using PortfolioApi.Controllers;

namespace PortfolioApi.Tests;

/// <summary>
/// Browser errors reported by the site land in the System log as "Frontend" rows: grouped,
/// cleaned of private text, with every field capped and anything else refused.
/// </summary>
public class ClientErrorsTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public ClientErrorsTests(TestApiFactory factory) => _factory = factory;

    private Task<HttpResponseMessage> Report(object body) =>
        _factory.CreateClient().PostAsJsonAsync("/api/client-errors", body);

    private async Task<List<JsonElement>> Rows(string marker)
    {
        var admin = _factory.CreateClient();
        admin.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", TestApiFactory.Token(TestApiFactory.AdminEmail));
        var all = await admin.GetFromJsonAsync<JsonElement>("/api/system-log");
        return all.EnumerateArray().Where(e => e.GetProperty("message").GetString()!.Contains(marker)).ToList();
    }

    /// <summary>The System log is saved in the background; wait until the rows show up.</summary>
    private async Task<List<JsonElement>> WaitForRows(string marker, Func<List<JsonElement>, bool> ready)
    {
        var rows = new List<JsonElement>();
        for (var i = 0; i < 50 && !ready(rows); i++)
        {
            await Task.Delay(100);
            rows = await Rows(marker);
        }
        return rows;
    }

    [Fact]
    public async Task A_report_becomes_a_frontend_row_and_repeats_on_other_pages_are_counted()
    {
        var marker = $"boom-{Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.Accepted, (await Report(new
        {
            kind = "render", name = "TypeError", message = $"Cannot read x ({marker})",
            stack = "TypeError: at Card (page.js:1:2)", path = "/projects/a?utm=secret#top", digest = "123",
        })).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await Report(new
        {
            kind = "render", name = "TypeError", message = $"Cannot read x ({marker})", path = "/projects/b",
        })).StatusCode);

        var rows = await WaitForRows(marker, r => r.Count == 1 && r[0].GetProperty("count").GetInt32() == 2);
        var row = Assert.Single(rows);
        Assert.Equal(ClientErrorsController.Source, row.GetProperty("source").GetString());
        Assert.Equal("Warning", row.GetProperty("level").GetString());
        Assert.Equal("TypeError", row.GetProperty("exceptionType").GetString());
        Assert.Equal(2, row.GetProperty("count").GetInt32());
        // The latest page is shown, without its query string.
        Assert.Contains("(on /projects/b)", row.GetProperty("message").GetString());
        Assert.DoesNotContain("utm", row.GetProperty("message").GetString());
    }

    [Fact]
    public async Task Private_text_is_masked_and_odd_error_names_are_dropped()
    {
        var marker = $"mask-{Guid.NewGuid():N}";
        await Report(new { kind = "unhandled", name = "not a <type>", message = $"{marker} for visitor@example.com" });

        var row = Assert.Single(await WaitForRows(marker, r => r.Count == 1));
        Assert.Contains("[email]", row.GetProperty("message").GetString());
        Assert.DoesNotContain("visitor@example.com", row.GetProperty("message").GetString());
        Assert.Equal(JsonValueKind.Null, row.GetProperty("exceptionType").ValueKind);
    }

    [Theory]
    [InlineData("other", "x")]   // unknown kind
    [InlineData("render", "")]   // no message
    public async Task Bad_reports_are_refused(string kind, string message)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Report(new { kind, message })).StatusCode);
    }

    [Fact]
    public async Task Oversized_fields_are_refused()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Report(new
        {
            kind = "render", message = "x", stack = new string('s', ClientErrorsController.MaxStack + 1),
        })).StatusCode);
    }
}

/// <summary>Own factory (own rate-limit counters), so it doesn't use up the other tests' allowance.</summary>
public class ClientErrorsRateLimitTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public ClientErrorsRateLimitTests(TestApiFactory factory) => _factory = factory;

    [Fact]
    public async Task A_visitor_can_send_10_reports_per_10_minutes()
    {
        var client = _factory.CreateClient();
        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 11; i++)
            statuses.Add((await client.PostAsJsonAsync("/api/client-errors",
                new { kind = "render", message = $"limit test {i}" })).StatusCode);

        Assert.All(statuses.Take(10), s => Assert.Equal(HttpStatusCode.Accepted, s));
        Assert.Equal(HttpStatusCode.TooManyRequests, statuses[10]);
    }
}
