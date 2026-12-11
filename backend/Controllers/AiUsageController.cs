// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PortfolioApi.Services.AiUsage;

namespace PortfolioApi.Controllers;

/// <summary>
/// The admin Dashboard's AI guide tab: today's Gemini calls per kind, visitor questions against
/// the daily limit, when the quota resets, and the last 30 days. Admin only, read only.
/// </summary>
[ApiController]
[Route("api/status/ai-usage")]
[Authorize(Policy = "AdminOnly")]
public class AiUsageController : ControllerBase
{
    private readonly AiUsageRecorder _usage;
    public AiUsageController(AiUsageRecorder usage) => _usage = usage;

    [HttpGet]
    public async Task<IActionResult> Summary(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(await _usage.GetSummaryAsync(ct));
    }
}
