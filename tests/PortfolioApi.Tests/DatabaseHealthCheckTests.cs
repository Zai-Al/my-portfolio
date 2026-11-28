// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using PortfolioApi.Data;
using PortfolioApi.Health;

namespace PortfolioApi.Tests;

/// <summary>
/// GET /health's database check: a caller that hangs up is not a database outage, so a
/// cancelled check must not come back "Unhealthy" (that would land in the System log).
/// </summary>
public class DatabaseHealthCheckTests
{
    // Nothing listens on port 1, so a real connection attempt would fail.
    private static AppDbContext UnreachableDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=127.0.0.1;Port=1;Database=none;Username=none;Password=none;Timeout=2",
                npgsql => npgsql.UseVector()).Options);

    private static HealthCheckContext Context(IHealthCheck check) =>
        new() { Registration = new HealthCheckRegistration("database", check, null, null) };

    [Fact]
    public async Task A_cancelled_check_is_cancelled_not_unhealthy()
    {
        await using var db = UnreachableDb();
        var check = new DatabaseHealthCheck(db);
        using var cancelled = new CancellationTokenSource();
        cancelled.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => check.CheckHealthAsync(Context(check), cancelled.Token));
    }

    [Fact]
    public async Task An_unreachable_database_is_still_unhealthy()
    {
        await using var db = UnreachableDb();
        var check = new DatabaseHealthCheck(db);

        var result = await check.CheckHealthAsync(Context(check), CancellationToken.None);

        Assert.Equal(HealthStatus.Unhealthy, result.Status);
    }
}
