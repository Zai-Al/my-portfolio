// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.Diagnostics;

/// <summary>Ok = working; Warn = working in a reduced way (e.g. a fallback); Fail = broken.</summary>
public enum CheckStatus { Ok, Warn, Fail }

/// <param name="Detail">One plain sentence for the admin: what was found.</param>
public record CheckOutcome(CheckStatus Status, string Detail);

/// <summary>
/// One button on the admin Status page: checks a service the site depends on, live, right now.
/// Checks only read or ping; they never change content. Adding a service = one class
/// registered as IDiagnosticCheck in Program.cs, and the page shows a new button.
/// </summary>
public interface IDiagnosticCheck
{
    /// <summary>Stable id used in the URL (POST /api/status/checks/{id}).</summary>
    string Id { get; }
    string Name { get; }
    /// <summary>What the check does, shown under its name.</summary>
    string Description { get; }
    Task<CheckOutcome> RunAsync(CancellationToken ct);
}
