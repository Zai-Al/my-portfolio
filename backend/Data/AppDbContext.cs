// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using PortfolioApi.Models;

namespace PortfolioApi.Data;

/// <summary>
/// Schema only. All portfolio content lives in the database and is managed
/// through the admin panel - nothing is seeded from code.
/// List properties (List&lt;string&gt;) map to Postgres text[] by Npgsql convention.
/// </summary>
public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    /// <summary>How JSON columns are written: camelCase, like the API.</summary>
    private static readonly JsonSerializerOptions JsonColumn = new(JsonSerializerDefaults.Web);

    public DbSet<Experience> Experiences => Set<Experience>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<SkillCategory> SkillCategories => Set<SkillCategory>();
    public DbSet<Skill> Skills => Set<Skill>();
    public DbSet<Certification> Certifications => Set<Certification>();
    public DbSet<Education> Education => Set<Education>();
    public DbSet<Guide> Guides => Set<Guide>();
    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();
    public DbSet<SiteSettings> SiteSettings => Set<SiteSettings>();
    public DbSet<KnowledgeChunk> KnowledgeChunks => Set<KnowledgeChunk>();
    public DbSet<SystemLogEntry> SystemLog => Set<SystemLogEntry>();
    public DbSet<AiUsage> AiUsage => Set<AiUsage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Project>().HasIndex(p => p.Slug).IsUnique();

        // "How it works" is one nested block that's always read and saved whole, so it's one
        // jsonb column. A plain converted property (not an owned type) so the shared update's
        // SetValues copies it like any other field.
        var howItWorks = modelBuilder.Entity<Project>().Property(p => p.HowItWorks)
            .HasConversion(
                v => v == null ? null : JsonSerializer.Serialize(v, JsonColumn),
                v => v == null ? null : JsonSerializer.Deserialize<ProjectHowItWorks>(v, JsonColumn),
                new ValueComparer<ProjectHowItWorks?>(
                    (a, b) => JsonSerializer.Serialize(a, JsonColumn) == JsonSerializer.Serialize(b, JsonColumn),
                    v => JsonSerializer.Serialize(v, JsonColumn).GetHashCode(),
                    v => v == null ? null : JsonSerializer.Deserialize<ProjectHowItWorks>(JsonSerializer.Serialize(v, JsonColumn), JsonColumn)));
        if (Database.IsNpgsql()) howItWorks.HasColumnType("jsonb");

        modelBuilder.Entity<Skill>()
            .HasOne(s => s.SkillCategory)
            .WithMany(c => c.Skills)
            .HasForeignKey(s => s.SkillCategoryId)
            .OnDelete(DeleteBehavior.Cascade);

        // pgvector lives in Supabase's "extensions" schema (keeps it out of public).
        modelBuilder.HasPostgresExtension("extensions", "vector");

        modelBuilder.Entity<KnowledgeChunk>(e =>
        {
            // Only Postgres (pgvector) can store vectors; the tests' in-memory database skips the column.
            if (Database.IsNpgsql())
                e.Property(k => k.Embedding).HasColumnType($"vector({KnowledgeChunk.EmbeddingDimensions})");
            else
                e.Ignore(k => k.Embedding);
            // The indexer upserts on this key.
            e.HasIndex(k => new { k.SourceType, k.SourceId, k.ChunkIndex }).IsUnique();
            // Cosine-distance search (<=>) for retrieval.
            if (Database.IsNpgsql())
                e.HasIndex(k => k.Embedding).HasMethod("hnsw").HasOperators("vector_cosine_ops");
        });

        modelBuilder.Entity<SystemLogEntry>(e =>
        {
            e.ToTable("SystemLog");
            // The writer finds an existing problem by this, to count a repeat.
            e.HasIndex(x => x.Fingerprint).IsUnique();
            // The admin list and the clean-up sort by when a problem last happened.
            e.HasIndex(x => x.LastSeen);
        });

        // One row per quota day and kind of Gemini call.
        modelBuilder.Entity<AiUsage>(e =>
        {
            e.ToTable("AiUsage");
            e.HasKey(u => new { u.Day, u.Kind });
        });

        // SiteSettings is a single row with a fixed id.
        modelBuilder.Entity<SiteSettings>().Property(s => s.Id).ValueGeneratedNever();
    }
}
