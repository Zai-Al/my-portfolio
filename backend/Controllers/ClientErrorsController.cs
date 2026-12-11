// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PortfolioApi.Services.Diagnostics;
using PortfolioApi.Services.SystemLog;

namespace PortfolioApi.Controllers;

/// <summary>
/// A crash in a visitor's browser, reported by the site (lib/reportError.ts).
/// Kind: "render" (a page's error boundary), "layout" (the last-resort boundary) or
/// "unhandled" (an error or rejected promise nothing caught).
/// </summary>
public record ClientErrorReport(
    [Required, RegularExpression("^(render|layout|unhandled)$")] string Kind,
    [Required, MaxLength(ClientErrorsController.MaxMessage)] string Message,
    [MaxLength(ClientErrorsController.MaxName)] string? Name,
    [MaxLength(ClientErrorsController.MaxStack)] string? Stack,
    [MaxLength(ClientErrorsController.MaxPath)] string? Path,
    [MaxLength(ClientErrorsController.MaxDigest)] string? Digest);

/// <summary>
/// Puts errors from the site (browser side) into the admin's System log, next to the API's
/// own problems. Public, so it is rate limited per visitor and overall, every field is capped,
/// and the text goes through the System log's usual clean-up (emails, tokens and keys masked).
/// Only the error itself is kept: no cookies, no request body beyond these fields, no IP.
/// </summary>
[ApiController]
[Route("api/client-errors")]
public partial class ClientErrorsController : ControllerBase
{
    public const int MaxMessage = 500;
    public const int MaxName = 100;
    public const int MaxStack = 4000;
    public const int MaxPath = 300;
    public const int MaxDigest = 100;

    /// <summary>The System log "source" of every browser error; the admin filters on it.</summary>
    public const string Source = "Frontend";

    private readonly SystemLogQueue _queue;
    private readonly AppInfo _app;

    public ClientErrorsController(SystemLogQueue queue, AppInfo app)
    {
        _queue = queue;
        _app = app;
    }

    /// <summary>
    /// Overall cap on top of the per-visitor "client-errors" policy: a broken release seen by
    /// many visitors is one grouped row anyway, and an attack from many addresses can't push
    /// the API's own problems out of the System log (its row cap removes the oldest first).
    /// </summary>
    public const int MaxPerHour = 120;

    private static readonly FixedWindowRateLimiter Overall = new(new FixedWindowRateLimiterOptions
    {
        PermitLimit = MaxPerHour, Window = TimeSpan.FromHours(1), QueueLimit = 0, AutoReplenishment = true,
    });

    [HttpPost]
    [AllowAnonymous]
    [EnableRateLimiting("client-errors")]
    public IActionResult Report(ClientErrorReport report)
    {
        using var lease = Overall.AttemptAcquire();
        if (!lease.IsAcquired) return StatusCode(StatusCodes.Status429TooManyRequests);

        var name = report.Name is not null && ErrorName().IsMatch(report.Name) ? report.Name : null;
        var message = OneLine(report.Message);
        var path = report.Path is null ? null : PathOnly(report.Path);

        // Grouped by kind + error name + message: the same crash on two pages is one row
        // (with a count), and the row shows the page where it happened last.
        var template = $"Frontend {report.Kind} error: {(name is null ? "" : name + ": ")}{message}";
        var text = template
            + (path is null ? "" : $" (on {path})")
            + (string.IsNullOrWhiteSpace(report.Digest) ? "" : $" [digest {OneLine(report.Digest)}]");

        _queue.Add(new LogEvent("Warning", Source, template, text, name, report.Stack, DateTime.UtcNow, _app.Origin));
        return Accepted();
    }

    /// <summary>"/projects/x?utm=…#top" → "/projects/x": query strings can carry anything.</summary>
    private static string PathOnly(string path)
    {
        var end = path.IndexOfAny(['?', '#']);
        return OneLine(end < 0 ? path : path[..end]);
    }

    private static string OneLine(string text) => Whitespace().Replace(text, " ").Trim();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    // "TypeError", "ChunkLoadError"… anything else is dropped rather than stored as a type.
    [GeneratedRegex(@"^[A-Za-z][A-Za-z0-9_]{0,99}$")]
    private static partial Regex ErrorName();
}
