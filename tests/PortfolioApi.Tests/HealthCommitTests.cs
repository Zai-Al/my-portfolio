// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.AspNetCore.Hosting;

namespace PortfolioApi.Tests;

/// <summary>
/// /health names the commit the API runs (X-App-Commit), so the live API check can wait for a
/// new release on Render. Only /health carries it, and only when the commit is known.
/// </summary>
public class HealthCommitTests : IClassFixture<TestApiFactory>
{
    private readonly TestApiFactory _factory;
    public HealthCommitTests(TestApiFactory factory) => _factory = factory;

    private static string? Commit(HttpResponseMessage response) =>
        response.Headers.TryGetValues("X-App-Commit", out var values) ? string.Join(",", values) : null;

    [Fact]
    public async Task Health_names_the_running_commit()
    {
        var client = _factory.WithWebHostBuilder(b => b.UseSetting("App:Commit", "0123abc")).CreateClient();

        Assert.Equal("0123abc", Commit(await client.GetAsync("/health")));
        Assert.Null(Commit(await client.GetAsync("/api/projects")));
    }

    [Fact]
    public async Task Without_a_known_commit_there_is_no_header()
    {
        var response = await _factory.CreateClient().GetAsync("/health");
        Assert.Null(Commit(response));
    }
}
