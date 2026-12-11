// Copyright (c) 2026 Zainab Alawi. All rights reserved.

namespace PortfolioApi.Services.AiUsage;

/// <summary>What a Gemini call was for: the Kind column of the AiUsage table.</summary>
public static class AiUsageKind
{
    /// <summary>A visitor's question to the AI guide (streamed answer).</summary>
    public const string Question = "question";
    /// <summary>The admin's "translate to Arabic".</summary>
    public const string Translation = "translation";
    /// <summary>Embedding a visitor's question to find the right site content.</summary>
    public const string Search = "search";
    /// <summary>Embedding site content while rebuilding the AI knowledge.</summary>
    public const string Index = "index";
    /// <summary>The Dashboard's live checks of Gemini and the AI search.</summary>
    public const string StatusCheck = "status-check";

    public static readonly string[] All = [Question, Translation, Search, Index, StatusCheck];

    /// <summary>Kinds that use the answer models (the embedding model has its own quota).</summary>
    public static readonly string[] AnswerModels = [Question, Translation];
}

/// <summary>
/// Marks the Gemini calls made inside it as one kind, whatever they are (e.g. the Dashboard's
/// checks ask a question and embed text, but neither is a visitor's). Flows with async calls.
/// </summary>
public static class AiUsageScope
{
    private static readonly AsyncLocal<string?> CurrentKind = new();

    public static string? Current => CurrentKind.Value;

    public static IDisposable Begin(string kind)
    {
        var previous = CurrentKind.Value;
        CurrentKind.Value = kind;
        return new Restore(previous);
    }

    private sealed class Restore(string? previous) : IDisposable
    {
        public void Dispose() => CurrentKind.Value = previous;
    }
}
