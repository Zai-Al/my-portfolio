// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using PortfolioApi.Data;
using PortfolioApi.Health;
using PortfolioApi.Services.Gemini;
using PortfolioApi.Services.Knowledge;
using PortfolioApi.Services.Turnstile;

namespace PortfolioApi.Services.Diagnostics;

/// <summary>The same check GET /health runs (and the uptime monitor sees).</summary>
public sealed class DatabaseCheck(DatabaseHealthCheck health) : IDiagnosticCheck
{
    public string Id => "database";
    public string Name => "Database";
    public string Description => "Can the API open a connection to Supabase? Same check as GET /health.";

    public async Task<CheckOutcome> RunAsync(CancellationToken ct)
    {
        var result = await health.CheckHealthAsync(
            new HealthCheckContext { Registration = new HealthCheckRegistration(Id, health, null, null) }, ct);
        return result.Status == HealthStatus.Healthy
            ? new(CheckStatus.Ok, "Connected.")
            : new(CheckStatus.Fail, result.Description ?? "Database unreachable");
    }
}

/// <summary>A tiny question to Gemini, the way "translate to Arabic" asks (main model, then the fallback).</summary>
public sealed class GeminiCheck(IGeminiClient gemini) : IDiagnosticCheck
{
    public string Id => "gemini";
    public string Name => "Gemini (AI answers)";
    public string Description => "Asks Gemini a one-word question: checks the API key, the daily quota and the model names.";

    public async Task<CheckOutcome> RunAsync(CancellationToken ct)
    {
        var reply = await gemini.GenerateJsonAsync(
            "You are a health check. Reply with exactly this JSON: {\"ok\": true}", "ping", ct);
        return reply.Outcome switch
        {
            GeminiOutcome.Ok => new(CheckStatus.Ok, "Gemini answered."),
            GeminiOutcome.NotConfigured => new(CheckStatus.Fail, "No Gemini API key is set (Gemini:ApiKey)."),
            GeminiOutcome.QuotaExceeded => new(CheckStatus.Fail, "The free daily quota is used up; it resets daily."),
            GeminiOutcome.Busy => new(CheckStatus.Warn, "Google's servers are busy (503) on both models; try again in a minute."),
            _ => new(CheckStatus.Fail, "The call failed; the System log has the details from GeminiClient."),
        };
    }
}

/// <summary>The AI guide's search: is the knowledge built, and does a search find it by meaning?</summary>
public sealed class AiSearchCheck(AppDbContext db, IGeminiClient gemini, KnowledgeRetriever retriever) : IDiagnosticCheck
{
    public string Id => "ai-search";
    public string Name => "AI guide search";
    public string Description => "Is the AI knowledge built, and does a sample search find content by meaning (embeddings) or only by keywords?";

    public async Task<CheckOutcome> RunAsync(CancellationToken ct)
    {
        var chunks = await db.KnowledgeChunks.CountAsync(ct);
        if (chunks == 0)
            return new(CheckStatus.Fail, "The AI knowledge is empty: use \"Rebuild AI knowledge\" on the AI Chatbot page.");
        var embedded = await db.KnowledgeChunks.CountAsync(c => c.Embedding != null, ct);

        const string sample = "projects and experience";
        var byMeaning = (await gemini.EmbedAsync([sample], EmbeddingTask.Query, ct)).Outcome == GeminiOutcome.Ok;
        var found = (await retriever.RetrieveAsync(sample, ct)).Count;

        var summary = $"{embedded} of {chunks} chunks searchable by meaning; a sample search found {found}.";
        if (found == 0) return new(CheckStatus.Fail, $"{summary} Visitors' questions would get no context.");
        if (!byMeaning || embedded < chunks)
            return new(CheckStatus.Warn, $"{summary} Partly keyword-only: rebuild the AI knowledge once Gemini works.");
        return new(CheckStatus.Ok, summary);
    }
}

/// <summary>Cloudflare Turnstile (guards "Show email"): is the secret key accepted?</summary>
public sealed class TurnstileCheck(ITurnstileVerifier turnstile) : IDiagnosticCheck
{
    public string Id => "turnstile";
    public string Name => "Turnstile (bot check)";
    public string Description => "Asks Cloudflare whether the Turnstile secret key is valid. Without it, \"Show email\" refuses everyone.";

    public async Task<CheckOutcome> RunAsync(CancellationToken ct) => await turnstile.CheckSecretAsync(ct) switch
    {
        TurnstileSecretStatus.Accepted => new(CheckStatus.Ok, "Cloudflare accepts the secret key."),
        TurnstileSecretStatus.NotConfigured => new(CheckStatus.Fail, "No secret key is set (Turnstile:SecretKey)."),
        TurnstileSecretStatus.Rejected => new(CheckStatus.Fail, "Cloudflare rejects the secret key: check it in Render."),
        _ => new(CheckStatus.Fail, "Couldn't reach Cloudflare."),
    };
}

/// <summary>Proves the System log pipeline end to end by logging a warning on purpose.</summary>
public sealed class SystemLogCheck(ILogger<SystemLogCheck> logger) : IDiagnosticCheck
{
    public string Id => "system-log";
    public string Name => "System log";
    public string Description => "Writes a test warning on purpose. It should appear in the System log within a few seconds.";

    public Task<CheckOutcome> RunAsync(CancellationToken ct)
    {
        logger.LogWarning("Test warning from the Status page (safe to delete)");
        return Task.FromResult(new CheckOutcome(CheckStatus.Ok,
            "Test warning sent: open the System log; it shows as a Warning from SystemLogCheck."));
    }
}
