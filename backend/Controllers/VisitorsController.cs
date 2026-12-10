// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PortfolioApi.Services.Visitors;

namespace PortfolioApi.Controllers;

/// <summary>The admin Dashboard's Visitors panel, read from GoatCounter. Admin only, read only.</summary>
[ApiController]
[Route("api/status/visitors")]
[Authorize(Policy = "AdminOnly")]
public class VisitorsController : ControllerBase
{
    private readonly VisitorStats _visitors;
    public VisitorsController(VisitorStats visitors) => _visitors = visitors;

    /// <param name="days">7, 30 or 90.</param>
    /// <param name="fresh">true ("refresh"): wait for a new answer if the last is over 5 minutes old.</param>
    [HttpGet]
    public async Task<IActionResult> Summary([FromQuery] int days = 30, [FromQuery] bool fresh = false,
        CancellationToken ct = default)
    {
        if (!VisitorStats.AllowedDays.Contains(days))
            return Problem($"days must be one of {string.Join(", ", VisitorStats.AllowedDays)}.",
                statusCode: StatusCodes.Status400BadRequest);
        if (!_visitors.Configured) return Ok(new { configured = false });
        try
        {
            return Ok(new { configured = true, summary = await _visitors.GetSummaryAsync(days, ct, fresh) });
        }
        catch (VisitorStatsUnavailableException ex)
        {
            return Problem(ex.Message, statusCode: StatusCodes.Status502BadGateway);
        }
    }
}
