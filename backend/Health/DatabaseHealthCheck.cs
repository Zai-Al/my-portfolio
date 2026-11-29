// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PortfolioApi.Data;

namespace PortfolioApi.Health;

/// <summary>Healthy when the API can reach the database. Used by GET /health.</summary>
public class DatabaseHealthCheck : IHealthCheck
{
    /// <summary>How long the database may take to answer before the check calls it a stall.</summary>
    public static readonly TimeSpan DefaultTimeout = TimeSpan.FromSeconds(5);

    private readonly AppDbContext _db;
    private readonly string _connectionString;
    private readonly TimeSpan _timeout;

    /// <param name="connectionString">The app's full connection string (EF hides the password
    /// once a connection has opened, so it can't be read back from the context).</param>
    public DatabaseHealthCheck(AppDbContext db, string connectionString, TimeSpan? timeout = null) =>
        (_db, _connectionString, _timeout) = (db, connectionString, timeout ?? DefaultTimeout);

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        // Deliberately not the caller's token: an uptime probe that gives up early must not stop
        // the check, or a database that never answers (e.g. every pooled connection in use) would
        // only ever show up as a cancelled request, never as a problem. Our own time limit ends it.
        var timeout = new CancellationTokenSource(_timeout);
        // On Postgres: our own connection (same connection string, so the same pool) rather than
        // the context's, so a stalled attempt can be left to finish without blocking the scope's
        // clean-up. Other providers (the in-memory test database) use EF's own check.
        var connection = _db.Database.IsNpgsql() ? new NpgsqlConnection(_connectionString) : null;
        var connect = connection is null ? _db.Database.CanConnectAsync(timeout.Token) : OpenAsync(connection);
        try
        {
            // WaitAsync as well as the token: while waiting for the server's first reply Npgsql
            // ignores cancellation and only gives up at its own connect timeout (15 s).
            return await connect.WaitAsync(_timeout)
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Unhealthy("Database unreachable");
        }
        catch (Exception ex) when (ex is TimeoutException || timeout.IsCancellationRequested)
        {
            return HealthCheckResult.Unhealthy($"Database didn't answer within {_timeout.TotalSeconds:0.#} s");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("Database unreachable", ex);
        }
        finally
        {
            // A stalled attempt is left to end at Npgsql's own timeout; then clean up and observe
            // its error so it isn't reported as an unobserved task exception.
            _ = connect.ContinueWith(async t =>
            {
                _ = t.Exception;
                if (connection is not null) await connection.DisposeAsync();
                timeout.Dispose();
            }, TaskScheduler.Default);
        }

        async Task<bool> OpenAsync(NpgsqlConnection c)
        {
            await c.OpenAsync(timeout.Token);
            return true;
        }
    }
}
