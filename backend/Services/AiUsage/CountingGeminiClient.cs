// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using PortfolioApi.Services.Gemini;

namespace PortfolioApi.Services.AiUsage;

/// <summary>
/// Wraps the real Gemini client and counts every call (AiUsageRecorder), so no caller can
/// forget to. The kind follows from the call (streamed answer = visitor question, JSON answer =
/// translation, query embedding = AI search, document embedding = knowledge rebuild) unless an
/// AiUsageScope says otherwise (the Dashboard's checks).
/// </summary>
public class CountingGeminiClient(IGeminiClient inner, AiUsageRecorder usage) : IGeminiClient
{
    public async Task<GeminiStream> StreamAsync(string systemInstruction, IReadOnlyList<GeminiTurn> contents,
        CancellationToken cancellationToken = default)
    {
        var result = await inner.StreamAsync(systemInstruction, contents, cancellationToken);
        await usage.RecordAsync(AiUsageScope.Current ?? AiUsageKind.Question, result.Outcome);
        return result;
    }

    public async Task<GeminiText> GenerateJsonAsync(string systemInstruction, string userText,
        CancellationToken cancellationToken = default)
    {
        var result = await inner.GenerateJsonAsync(systemInstruction, userText, cancellationToken);
        await usage.RecordAsync(AiUsageScope.Current ?? AiUsageKind.Translation, result.Outcome);
        return result;
    }

    public async Task<GeminiEmbeddings> EmbedAsync(IReadOnlyList<string> texts, EmbeddingTask task,
        CancellationToken cancellationToken = default)
    {
        var result = await inner.EmbedAsync(texts, task, cancellationToken);
        // An empty batch makes no call.
        if (texts.Count > 0)
            await usage.RecordAsync(
                AiUsageScope.Current ?? (task == EmbeddingTask.Query ? AiUsageKind.Search : AiUsageKind.Index),
                result.Outcome);
        return result;
    }
}
