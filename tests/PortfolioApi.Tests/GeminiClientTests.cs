// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Net;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using PortfolioApi.Services.Gemini;

namespace PortfolioApi.Tests;

/// <summary>
/// Falling back to the second model, and what that leaves in the System log: a busy first
/// model that the fallback covers is routine, not a problem; a used-up quota or no answer at all is.
/// </summary>
public class GeminiClientTests
{
    private const string First = "first-model";
    private const string Second = "second-model";

    /// <summary>Answers each model with the given status; 200 = a one-line answer.</summary>
    private sealed class FakeGoogle(Dictionary<string, HttpStatusCode> statuses) : HttpMessageHandler
    {
        public List<string> Asked { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var model = statuses.Keys.Single(m => request.RequestUri!.AbsolutePath.Contains($"/{m}:"));
            Asked.Add(model);
            var status = statuses[model];
            var body = status == HttpStatusCode.OK
                ? """{"candidates":[{"content":{"parts":[{"text":"{}"}]}}]}"""
                : "{}";
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body) });
        }
    }

    private sealed class RecordingLogger : ILogger<GeminiClient>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) => Entries.Add((logLevel, formatter(state, exception)));
    }

    private static (GeminiClient Client, FakeGoogle Google, RecordingLogger Log) Create(
        HttpStatusCode first, HttpStatusCode second)
    {
        var google = new FakeGoogle(new() { [First] = first, [Second] = second });
        var log = new RecordingLogger();
        var options = Options.Create(new GeminiOptions { ApiKey = "test", Model = First, FallbackModel = Second });
        return (new GeminiClient(new HttpClient(google), options, log), google, log);
    }

    private static List<string> Warnings(RecordingLogger log) =>
        log.Entries.Where(e => e.Level >= LogLevel.Warning).Select(e => e.Message).ToList();

    [Fact]
    public async Task A_busy_first_model_covered_by_the_fallback_is_not_a_warning()
    {
        var (client, google, log) = Create(HttpStatusCode.ServiceUnavailable, HttpStatusCode.OK);

        var stream = await client.StreamAsync("system", [new GeminiTurn("user", "hi")]);
        var json = await client.GenerateJsonAsync("system", "hi");

        Assert.Equal(GeminiOutcome.Ok, stream.Outcome);
        Assert.Equal(GeminiOutcome.Ok, json.Outcome);
        Assert.Equal([First, Second, First, Second], google.Asked);
        Assert.Empty(Warnings(log));
        Assert.Contains(log.Entries, e => e.Level == LogLevel.Information && e.Message.Contains("busy"));
    }

    [Fact]
    public async Task A_used_up_quota_is_still_a_warning_even_when_the_fallback_answers()
    {
        var (client, _, log) = Create(HttpStatusCode.TooManyRequests, HttpStatusCode.OK);

        var stream = await client.StreamAsync("system", [new GeminiTurn("user", "hi")]);

        Assert.Equal(GeminiOutcome.Ok, stream.Outcome);
        Assert.Equal([$"Gemini model {First} returned 429"], Warnings(log));
    }

    [Fact]
    public async Task Both_models_busy_means_no_answer_and_a_warning()
    {
        var (client, _, log) = Create(HttpStatusCode.ServiceUnavailable, HttpStatusCode.ServiceUnavailable);

        var stream = await client.StreamAsync("system", [new GeminiTurn("user", "hi")]);

        Assert.Equal(GeminiOutcome.Busy, stream.Outcome);
        Assert.Equal([$"Gemini model {Second} returned 503"], Warnings(log));
    }

    [Fact]
    public async Task Any_other_refusal_is_a_warning_and_the_fallback_is_not_tried()
    {
        var (client, google, log) = Create(HttpStatusCode.BadRequest, HttpStatusCode.OK);

        var json = await client.GenerateJsonAsync("system", "hi");

        Assert.Equal(GeminiOutcome.Failed, json.Outcome);
        Assert.Equal([First], google.Asked);
        Assert.Equal([$"Gemini model {First} returned 400"], Warnings(log));
    }
}
