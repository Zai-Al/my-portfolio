// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.Turnstile;

/// <summary>What Cloudflare says about our secret key (admin Status page).</summary>
public enum TurnstileSecretStatus { Accepted, Rejected, NotConfigured, Unreachable }

/// <summary>Checks a Cloudflare Turnstile token: did a real browser pass the challenge?</summary>
public interface ITurnstileVerifier
{
    /// <param name="token">The token the widget gave the browser (single use, valid 5 minutes).</param>
    /// <param name="expectedAction">Must match the widget's action, so a token made for one thing can't unlock another.</param>
    /// <param name="remoteIp">The visitor's IP, passed on to Cloudflare as an extra signal.</param>
    Task<bool> VerifyAsync(string token, string expectedAction, string? remoteIp, CancellationToken ct = default);

    /// <summary>Is the secret key valid? Sends a dummy token: Cloudflare names a bad secret separately.</summary>
    Task<TurnstileSecretStatus> CheckSecretAsync(CancellationToken ct = default);
}
