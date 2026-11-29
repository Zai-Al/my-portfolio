// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.Diagnostics;

/// <summary>
/// Which copy of the API this is and which code it runs. Shown on the admin Status page, and
/// every System log row is stamped with <see cref="Origin"/>: a local API writes into the same
/// live database, so without it a local test can look like a problem on the live site.
/// </summary>
/// <param name="Origin">"render" on Render, "local" in Development, else the environment name.
/// App:Origin overrides.</param>
/// <param name="Commit">The deployed git commit (Render sets RENDER_GIT_COMMIT); null locally.</param>
/// <param name="StartedAt">When this copy started (UTC).</param>
public sealed record AppInfo(string Origin, string? Commit, DateTime StartedAt)
{
    public static AppInfo From(IHostEnvironment env, IConfiguration config) => new(
        config["App:Origin"]
            ?? (config["RENDER"] == "true" ? "render"
                : env.IsDevelopment() ? "local"
                : env.EnvironmentName.ToLowerInvariant()),
        config["RENDER_GIT_COMMIT"] ?? config["App:Commit"],
        DateTime.UtcNow);
}
