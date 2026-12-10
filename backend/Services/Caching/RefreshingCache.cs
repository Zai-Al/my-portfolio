// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;

namespace PortfolioApi.Services.Caching;

/// <summary>
/// "Show the last answer at once, fetch a new one in the background": for admin panels that read
/// an outside service with a rate limit (GitHub, GoatCounter). An answer younger than maxAge is
/// returned as is. An older one is still returned at once while one background load replaces it;
/// waitForFresh ("refresh") waits for that new answer instead. Answers are kept for an hour.
/// Callers asking at the same moment share one load, so the service is asked once.
/// </summary>
public static class RefreshingCache
{
    private static readonly TimeSpan KeepFor = TimeSpan.FromHours(1);
    // Loads running now, one per key: callers arriving meanwhile wait for the same one.
    private static readonly ConcurrentDictionary<string, Lazy<Task<object?>>> Loading = new();

    private sealed record Entry<T>(T Value, DateTime At);

    public static async Task<T> GetRefreshingAsync<T>(this IMemoryCache cache, string key, TimeSpan maxAge,
        Func<CancellationToken, Task<T>> load, bool waitForFresh, CancellationToken ct)
    {
        if (cache.TryGetValue(key, out Entry<T>? cached) && cached is not null)
        {
            if (DateTime.UtcNow - cached.At <= maxAge) return cached.Value;
            if (waitForFresh) return await LoadAsync(cache, key, load, ct);
            _ = LoadAsync(cache, key, load, CancellationToken.None)
                .ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted); // keep the last answer
            return cached.Value;
        }
        return await LoadAsync(cache, key, load, ct);
    }

    /// <summary>
    /// Runs the load, or joins one already running for this key. The shared load isn't tied to
    /// one caller's request (that caller may leave); `ct` only stops this caller's wait.
    /// </summary>
    private static async Task<T> LoadAsync<T>(IMemoryCache cache, string key,
        Func<CancellationToken, Task<T>> load, CancellationToken ct)
    {
        // Per cache as well as per key (tests use a cache each).
        var id = $"{System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(cache)}:{key}";
        var lazy = Loading.GetOrAdd(id, _key => new Lazy<Task<object?>>(async () =>
        {
            try
            {
                var value = await load(CancellationToken.None);
                cache.Set(key, new Entry<T>(value, DateTime.UtcNow), KeepFor);
                return value;
            }
            finally { Loading.TryRemove(id, out _); }
        }));
        return (T)(await lazy.Value.WaitAsync(ct))!;
    }
}
