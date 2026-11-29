// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PortfolioApi.Services.GitHub;

namespace PortfolioApi.Controllers;

/// <summary>The admin Dashboard's GitHub panel: CI runs, branches, the latest release, open PRs. Admin only, read only.</summary>
[ApiController]
[Route("api/status/github")]
[Authorize(Policy = "AdminOnly")]
public class GitHubController : ControllerBase
{
    private readonly GitHubStatus _github;
    public GitHubController(GitHubStatus github) => _github = github;

    /// <param name="fresh">true ("refresh"): wait for a new answer if the last is over a minute old.</param>
    [HttpGet]
    public async Task<IActionResult> Summary([FromQuery] bool fresh, CancellationToken ct)
    {
        if (!_github.Configured) return Ok(new { configured = false });
        try
        {
            return Ok(new { configured = true, summary = await _github.GetSummaryAsync(ct, fresh) });
        }
        catch (GitHubUnavailableException ex)
        {
            return Problem(ex.Message, statusCode: StatusCodes.Status502BadGateway);
        }
    }

    /// <summary>For a failed run: the jobs and steps that failed.</summary>
    [HttpGet("runs/{id:long}/failures")]
    public async Task<IActionResult> Failures(long id, CancellationToken ct)
    {
        if (!_github.Configured) return NotFound();
        try
        {
            return Ok(await _github.GetFailedStepsAsync(id, ct));
        }
        catch (GitHubUnavailableException ex)
        {
            return Problem(ex.Message, statusCode: StatusCodes.Status502BadGateway);
        }
    }
}
