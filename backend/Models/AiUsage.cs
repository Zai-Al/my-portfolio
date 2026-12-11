// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.ComponentModel.DataAnnotations;

namespace PortfolioApi.Models;

/// <summary>
/// How many Gemini calls the API made on one quota day, for one kind of call (see
/// Services/AiUsage/AiUsageKind). Gemini doesn't say how much free quota is left, so the API
/// counts its own calls. Only numbers and times: never questions, answers or visitor details.
/// </summary>
public class AiUsage
{
    /// <summary>Gemini's quota day (it resets at midnight Pacific time), not the UTC date.</summary>
    public DateOnly Day { get; set; }
    /// <summary>"question", "translation", "search", "index" or "status-check".</summary>
    [MaxLength(32)] public string Kind { get; set; } = "";
    /// <summary>Calls made to Gemini (a call that tried both models counts once).</summary>
    public int Calls { get; set; }
    public int Answered { get; set; }
    /// <summary>Gemini said the free quota is used up (429 on the last model tried).</summary>
    public int QuotaHits { get; set; }
    /// <summary>Gemini was too busy (503 on the last model tried).</summary>
    public int Busy { get; set; }
    public DateTime? LastAnsweredAt { get; set; }
    public DateTime? LastQuotaHitAt { get; set; }
}
