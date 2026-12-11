// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.AiUsage;

/// <summary>The "Ai" config section (appsettings, or Ai__* env vars on Render).</summary>
public class AiOptions
{
    public const string Section = "Ai";

    /// <summary>
    /// Visitor questions per quota day before the AI guide rests until the reset. Set it a little
    /// under the main model's free requests-per-day limit (Google AI Studio → Usage). 0 = no limit
    /// of our own: the guide then rests only when Gemini itself says the quota is used up.
    /// </summary>
    public int DailyQuestionLimit { get; set; }
}
