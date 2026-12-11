// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Diagnostics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Services.AiUsage;
using PortfolioApi.Services.Diagnostics;

namespace PortfolioApi.Controllers;

/// <summary>
/// The admin Dashboard: which version is running where, a few counts from our own database,
/// and live checks of every service the site depends on. Admin only.
/// </summary>
[ApiController]
[Route("api/status")]
[Authorize(Policy = "AdminOnly")]
public class StatusController : ControllerBase
{
    /// <summary>A check that takes longer than this counts as failed.</summary>
    public static readonly TimeSpan CheckTimeout = TimeSpan.FromSeconds(30);

    private readonly AppInfo _app;
    private readonly AppDbContext _db;
    private readonly IEnumerable<IDiagnosticCheck> _checks;
    private readonly ILogger<StatusController> _logger;

    public StatusController(AppInfo app, AppDbContext db, IEnumerable<IDiagnosticCheck> checks, ILogger<StatusController> logger)
    {
        _app = app;
        _db = db;
        _checks = checks;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var weekAgo = DateTime.UtcNow.AddDays(-7);
        var open = _db.SystemLog.Where(e => !e.Resolved);
        return Ok(new
        {
            origin = _app.Origin,
            commit = _app.Commit,
            startedAt = _app.StartedAt,
            counts = new
            {
                openProblems = await open.CountAsync(),
                // Every Gemini warning (quota, busy, failed calls), counted over its repeats.
                openGeminiProblems = await open.Where(e => e.Source.EndsWith(".GeminiClient")).SumAsync(e => e.Count),
                messagesLast7Days = await _db.ContactMessages.CountAsync(m => m.ReceivedAt >= weekAgo),
                unreadMessages = await _db.ContactMessages.CountAsync(m => !m.Read),
            },
            checks = _checks.Select(c => new { id = c.Id, name = c.Name, description = c.Description }),
        });
    }

    /// <summary>Runs one check now. A failure (or warning) is also logged, so it shows in the System log.</summary>
    [HttpPost("checks/{id}")]
    [EnableRateLimiting("diagnostics")]
    public async Task<IActionResult> Run(string id)
    {
        var check = _checks.FirstOrDefault(c => c.Id == id);
        if (check is null) return NotFound();

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(HttpContext.RequestAborted);
        timeout.CancelAfter(CheckTimeout);
        var watch = Stopwatch.StartNew();
        CheckOutcome outcome;
        try
        {
            // Its Gemini calls count as checks, not as visitors' questions or searches.
            using (AiUsageScope.Begin(AiUsageKind.StatusCheck))
                outcome = await check.RunAsync(timeout.Token);
        }
        catch (OperationCanceledException) when (!HttpContext.RequestAborted.IsCancellationRequested)
        {
            outcome = new(CheckStatus.Fail, $"No answer within {CheckTimeout.TotalSeconds:0} s.");
        }
        catch (Exception ex)
        {
            outcome = new(CheckStatus.Fail, $"The check crashed: {ex.GetType().Name}: {ex.Message}");
        }
        watch.Stop();

        if (outcome.Status != CheckStatus.Ok)
            _logger.LogWarning("Status check {Check} {Status}: {Detail}", check.Id,
                outcome.Status == CheckStatus.Fail ? "failed" : "warned", outcome.Detail);

        return Ok(new
        {
            id = check.Id,
            status = outcome.Status.ToString().ToLowerInvariant(),
            detail = outcome.Detail,
            ms = watch.ElapsedMilliseconds,
            checkedAt = DateTime.UtcNow,
        });
    }
}
