// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using Microsoft.Extensions.Diagnostics.HealthChecks;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PortfolioApi.Data;
using PortfolioApi.Health;
using PortfolioApi.Services.AiUsage;
using PortfolioApi.Services.Diagnostics;
using PortfolioApi.Services.Knowledge;
using PortfolioApi.Services.Gemini;
using PortfolioApi.Services.GitHub;
using PortfolioApi.Services.SystemLog;
using PortfolioApi.Services.Turnstile;
using PortfolioApi.Services.Visitors;

var builder = WebApplication.CreateBuilder(args);

// --- Database ---
// Supabase's session pooler allows only 15 clients in total, shared by every running
// copy of this API (local + Render). Without a cap, Npgsql opens up to 100 and keeps idle
// ones for 5 minutes, so a burst of page loads hits the limit and requests fail.
// Capped here, extra requests wait briefly for a free connection instead of failing.
// A local API (Development) gets 2: during a deploy the old and new Render containers need
// 5 each, and a local API with 5 used up the last ones, so the new container failed its
// health check until the local API stopped (26 Nov 2026). Database:MaxPoolSize overrides both.
var connectionString = new NpgsqlConnectionStringBuilder(
    builder.Configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection is not configured."))
{
    MaxPoolSize = builder.Configuration.GetValue("Database:MaxPoolSize", builder.Environment.IsDevelopment() ? 2 : 5),
    ConnectionIdleLifetime = 60, // seconds; give idle connections back to the pooler sooner
    // ...except one, kept open: opening a new connection to Supabase takes ~2 s, which the first
    // request after a quiet minute paid every time. Costs one of the pooler's 15 slots per copy.
    MinPoolSize = builder.Configuration.GetValue("Database:MinPoolSize", 1),
}.ConnectionString;
// UseVector: pgvector support (the AI guide's embeddings). The interceptor queues an AI
// knowledge rebuild whenever a save changes content the chatbot answers from.
builder.Services.AddSingleton<KnowledgeIndexQueue>();
builder.Services.AddSingleton<KnowledgeChangeInterceptor>();
builder.Services.AddDbContext<AppDbContext>((services, options) => options
    .UseNpgsql(connectionString, npgsql => npgsql.UseVector())
    .AddInterceptors(services.GetRequiredService<KnowledgeChangeInterceptor>()));

// --- Auth: Supabase Auth (single admin user, created directly in the Supabase dashboard) ---
// The frontend signs in via supabase-js and sends the resulting access token as a
// Bearer token; we verify it was issued by our Supabase project AND that it belongs
// to the one admin account - Supabase projects allow public sign-up by default, so
// "issued by our project" alone is NOT enough to prove someone is the site owner.
var supabaseUrl = builder.Configuration["Supabase:Url"]
    ?? throw new InvalidOperationException("Supabase:Url is not configured.");
supabaseUrl = supabaseUrl.TrimEnd('/');
var adminEmail = builder.Configuration["Supabase:AdminEmail"]
    ?? throw new InvalidOperationException("Supabase:AdminEmail is not configured.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        // Authority alone is enough - JwtBearerHandler derives the standard
        // OIDC metadata URL ({Authority}/.well-known/openid-configuration)
        // from it, so we don't need to hand-build that path ourselves.
        options.Authority = $"{supabaseUrl}/auth/v1";
        options.Audience = builder.Configuration["Supabase:Audience"] ?? "authenticated";
        // Keep raw claim names ("email") instead of the legacy ClaimTypes remap.
        options.MapInboundClaims = false;
    });
// Two-factor: Supabase sets "aal" = "aal2" only after the authenticator-app code
// is verified, so a stolen password alone can't write anything. Escape hatch
// (e.g. lost phone): set Supabase__RequireMfa=false in Render, fix, set it back.
var requireMfa = builder.Configuration.GetValue("Supabase:RequireMfa", true);
builder.Services.AddAuthorization(options =>
{
    void Admin(Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder policy)
    {
        policy.RequireAuthenticatedUser().RequireClaim("email", adminEmail);
        if (requireMfa) policy.RequireClaim("aal", "aal2");
    }
    options.AddPolicy("AdminOnly", Admin);

    // Secure by default: any endpoint without its own [Authorize] or [AllowAnonymous] gets the
    // admin rule, so a forgotten attribute locks an endpoint instead of exposing it.
    // Public endpoints say so with [AllowAnonymous].
    var fallback = new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder();
    Admin(fallback);
    options.FallbackPolicy = fallback.Build();
});

// --- Client IPs behind Render's proxy (needed for per-IP rate limits) ---
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Render's proxy address isn't fixed; trust the one hop it adds.
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
    options.ForwardLimit = 1;
});

// --- Rate limits: the contact form, the AI chat, "Show email" and browser error reports are the only public writes ---
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("contact", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
            }));
    // AI chat: 10 questions a minute and 100 a day per visitor. Stops one person (or bot)
    // from using up the shared free Gemini quota for everyone.
    options.AddPolicy("ask", context =>
        RateLimitPartition.Get(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => RateLimiter.CreateChained(
                new FixedWindowRateLimiter(new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true,
                }),
                new FixedWindowRateLimiter(new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 100, Window = TimeSpan.FromDays(1), QueueLimit = 0, AutoReplenishment = true,
                }))));
    // "Show email": a person clicks it once or twice; 10 per 10 minutes is plenty.
    options.AddPolicy("reveal", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
            }));
    // Admin Status checks: admin-only already; the Gemini ones use the shared free quota, so a
    // stuck "run all" (or a stolen session) can't burn it. 30 checks = 6 full runs per 10 minutes.
    options.AddPolicy("diagnostics", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
            }));
    // Admin "translate to Arabic": admin-only already; this just keeps a stuck button (or a
    // stolen session) from burning the Gemini free quota.
    options.AddPolicy("translate", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
            }));
    // Browser error reports: a page sends at most 5 itself, so 10 per 10 minutes per visitor is
    // plenty. ClientErrorsController adds an overall cap, so many visitors can't flood the log.
    options.AddPolicy("client-errors", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
            }));
});

// --- Cloudflare Turnstile: proves a real browser before the email is given out ---
builder.Services.Configure<TurnstileOptions>(builder.Configuration.GetSection(TurnstileOptions.Section));
builder.Services.AddHttpClient<ITurnstileVerifier, TurnstileVerifier>(client => client.Timeout = TimeSpan.FromSeconds(10));

// --- CORS: allow the deployed frontend to call this API ---
var allowedOrigin = builder.Configuration["FrontendOrigin"] ?? "http://localhost:3000";
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(allowedOrigin).AllowAnyHeader().AllowAnyMethod());
});

// --- AI guide (RAG): Gemini client, knowledge rebuilds in the background, retrieval ---
builder.Services.Configure<GeminiOptions>(builder.Configuration.GetSection(GeminiOptions.Section));
builder.Services.Configure<KnowledgeOptions>(builder.Configuration.GetSection(KnowledgeOptions.Section));
builder.Services.AddHttpClient<GeminiClient>(client => client.Timeout = TimeSpan.FromSeconds(60));
// Every Gemini call is counted (AiUsage table), which also decides when the AI guide rests.
builder.Services.Configure<AiOptions>(builder.Configuration.GetSection(AiOptions.Section));
builder.Services.AddSingleton<AiUsageRecorder>();
builder.Services.AddScoped<IGeminiClient>(services => new CountingGeminiClient(
    services.GetRequiredService<GeminiClient>(), services.GetRequiredService<AiUsageRecorder>()));
builder.Services.AddScoped<KnowledgeIndexer>();
builder.Services.AddScoped<KnowledgeRetriever>();
builder.Services.AddHostedService<KnowledgeIndexWorker>();

// --- Data Protection: ASP.NET makes keys for cookies and form tokens at startup and warns that
// a container loses them on restart. This API has neither (admin sign-in is a Supabase bearer
// token), so those warnings say nothing useful: only its real errors are logged (and reach the
// System log). ---
builder.Logging.AddFilter("Microsoft.AspNetCore.DataProtection", LogLevel.Error);

// --- System log: every Warning or worse, from anywhere in the API, saved in the background
// as one row per distinct problem and shown in the admin (Services/SystemLog).
// Each row is stamped with this copy's origin ("render" / "local"): a local API writes into the
// same live database. ---
var appInfo = AppInfo.From(builder.Environment, builder.Configuration);
builder.Services.AddSingleton(appInfo);
var systemLogQueue = new SystemLogQueue();
builder.Services.AddSingleton(systemLogQueue);
builder.Logging.AddProvider(new SystemLogProvider(systemLogQueue, appInfo.Origin));
builder.Services.AddHostedService<SystemLogWriter>();

// --- HSTS: browsers only talk to the API over HTTPS (2 years). Added to HTTPS responses
// outside Development; localhost is never included. ---
builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromDays(730);
    options.IncludeSubDomains = true;
});

// --- Errors: unhandled exceptions become a plain ProblemDetails 500 (no stack traces) ---
builder.Services.AddProblemDetails();

// --- GET /health: is the API up and can it reach the database? (used by the keep-alive ping) ---
builder.Services.AddScoped(services => new DatabaseHealthCheck(services.GetRequiredService<AppDbContext>(), connectionString));
builder.Services.AddHealthChecks().Add(new HealthCheckRegistration("database",
    services => services.GetRequiredService<DatabaseHealthCheck>(), null, null));

// --- Admin Dashboard: one live check per service the site depends on (Services/Diagnostics).
// A new service = a new IDiagnosticCheck here, and the page shows a new button. ---
builder.Services.AddScoped<IDiagnosticCheck, DatabaseCheck>();
builder.Services.AddScoped<IDiagnosticCheck, GeminiCheck>();
builder.Services.AddScoped<IDiagnosticCheck, AiSearchCheck>();
builder.Services.AddScoped<IDiagnosticCheck, TurnstileCheck>();

// --- Admin Dashboard, GitHub panel: CI runs, branches, release, open PRs (read only). ---
builder.Services.AddMemoryCache();
builder.Services.Configure<GitHubOptions>(builder.Configuration.GetSection(GitHubOptions.Section));
builder.Services.AddHttpClient<GitHubStatus>(client => client.Timeout = TimeSpan.FromSeconds(15));

// --- Admin Dashboard, Visitors panel: GoatCounter's numbers (read only). ---
builder.Services.Configure<GoatCounterOptions>(builder.Configuration.GetSection(GoatCounterOptions.Section));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpClient<VisitorStats>(client => client.Timeout = TimeSpan.FromSeconds(15));

// Only fields marked [Required] are mandatory; other strings may be left empty.
builder.Services.AddControllers(options =>
    options.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true);

var app = builder.Build();

// Security headers on every response. The API only returns JSON, so nothing may frame it,
// guess its content type or load anything from it. Set when the response starts, so error
// responses (which clear headers) get them too.
app.Use((context, next) =>
{
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;
        headers.XContentTypeOptions = "nosniff";
        headers.XFrameOptions = "DENY";
        headers["Referrer-Policy"] = "no-referrer";
        headers.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
        // /health also says which commit this copy runs, so the live API check
        // (.github/workflows/api-check.yml) can wait until Render has switched to a new release.
        // The repository is public: the commit is no secret.
        if (appInfo.Commit is { } commit && context.Request.Path == "/health")
            headers["X-App-Commit"] = commit;
        return Task.CompletedTask;
    });
    return next();
});

// In Development the detailed error page still shows; elsewhere visitors get a short ProblemDetails.
if (!app.Environment.IsDevelopment()) app.UseExceptionHandler();
app.UseForwardedHeaders(); // before anything that checks HTTPS or the client IP (HSTS, rate limits)
if (!app.Environment.IsDevelopment()) app.UseHsts();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHealthChecks("/health").AllowAnonymous(); // public: used by the uptime monitor

app.Run();

// Lets the integration tests (tests/PortfolioApi.Tests) start this app in memory.
public partial class Program { }
