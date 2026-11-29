// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using System.Net.Sockets;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using PortfolioApi.Data;
using PortfolioApi.Health;

namespace PortfolioApi.Tests;

/// <summary>
/// GET /health's database check: it reports a database that is down or stalled even when the
/// caller (an uptime probe) gives up first, and never hangs past its own time limit.
/// </summary>
public class DatabaseHealthCheckTests
{
    private static string ConnectionString(int port) =>
        $"Host=127.0.0.1;Port={port};Database=none;Username=none;Password=none;Timeout=30";

    private static DatabaseHealthCheck Check(int port, TimeSpan? timeout = null) =>
        new(new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql(ConnectionString(port), npgsql => npgsql.UseVector()).Options),
            ConnectionString(port), timeout);

    // Nothing listens on port 1, so connecting fails straight away.
    private const int Unreachable = 1;

    private static HealthCheckContext Context(IHealthCheck check) =>
        new() { Registration = new HealthCheckRegistration("database", check, null, null) };

    [Fact]
    public async Task An_unreachable_database_is_unhealthy()
    {
        var check = Check(Unreachable);

        var result = await check.CheckHealthAsync(Context(check), CancellationToken.None);

        Assert.Equal(HealthStatus.Unhealthy, result.Status);
        Assert.Equal("Database unreachable", result.Description);
    }

    [Fact]
    public async Task A_caller_that_gives_up_does_not_hide_the_problem()
    {
        var check = Check(Unreachable);
        using var gaveUp = new CancellationTokenSource();
        gaveUp.Cancel();

        var result = await check.CheckHealthAsync(Context(check), gaveUp.Token);

        Assert.Equal(HealthStatus.Unhealthy, result.Status);
    }

    [Fact]
    public async Task A_database_that_never_answers_is_reported_as_a_stall()
    {
        // Accepts the connection and then says nothing, like a pooler with no free slots. It must
        // really accept: Npgsql then ignores cancellation and waits out its own 30 s timeout here,
        // which a check relying on the token alone missed (found by hand, 29 Nov 2026).
        using var silent = new TcpListener(IPAddress.Loopback, 0);
        silent.Start();
        var held = new List<TcpClient>();
        _ = Task.Run(async () => { while (true) held.Add(await silent.AcceptTcpClientAsync()); });
        var check = Check(((IPEndPoint)silent.LocalEndpoint).Port, TimeSpan.FromMilliseconds(300));

        var started = DateTime.UtcNow;
        var result = await check.CheckHealthAsync(Context(check), CancellationToken.None);

        Assert.Equal(HealthStatus.Unhealthy, result.Status);
        Assert.StartsWith("Database didn't answer within", result.Description);
        Assert.True(DateTime.UtcNow - started < TimeSpan.FromSeconds(10), "the check must stop at its own time limit");
    }
}
