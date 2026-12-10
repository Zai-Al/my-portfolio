// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.ComponentModel.DataAnnotations;
namespace PortfolioApi.Models;

/// <summary>
/// A project's "How it works" section: its architecture as layers (top to bottom, e.g. browser →
/// web app → API → database) and a list of key points (e.g. how it's kept secure). Edited in the
/// admin's project form and stored as one JSON column. Every text has an optional Arabic twin.
/// </summary>
public class ProjectHowItWorks
{
    public const int MaxText = 600;

    /// <summary>One or two sentences above the diagram.</summary>
    [MaxLength(MaxText)] public string? Intro { get; set; }
    [MaxLength(MaxText)] public string? IntroAr { get; set; }

    [MaxLength(12)] public List<HowItWorksLayer> Layers { get; set; } = new();

    /// <summary>The heading above the points; empty = the site's default ("Security").</summary>
    [MaxLength(80)] public string? PointsHeading { get; set; }
    [MaxLength(80)] public string? PointsHeadingAr { get; set; }

    [MaxLength(20)] public List<HowItWorksPoint> Points { get; set; } = new();
}

/// <summary>One box in the diagram, with the arrow that leads into it and its side services.</summary>
public class HowItWorksLayer
{
    [MaxLength(120)] public string Name { get; set; } = "";
    [MaxLength(120)] public string? NameAr { get; set; }

    /// <summary>Where it runs, e.g. "Vercel" (no Arabic twin: product names stay as they are).</summary>
    [MaxLength(120)] public string? Host { get; set; }

    [MaxLength(ProjectHowItWorks.MaxText)] public string? Role { get; set; }
    [MaxLength(ProjectHowItWorks.MaxText)] public string? RoleAr { get; set; }

    /// <summary>The label on the arrow from the layer above, e.g. "JSON over HTTPS". Ignored on the first layer.</summary>
    [MaxLength(120)] public string? Link { get; set; }
    [MaxLength(120)] public string? LinkAr { get; set; }

    /// <summary>Outside services this layer uses, e.g. "Google Gemini: AI answers".</summary>
    [MaxLength(12)] public List<string> Services { get; set; } = new();
    [MaxLength(12)] public List<string> ServicesAr { get; set; } = new();
}

/// <summary>One card under the diagram, e.g. "Two-factor admin" and a sentence about it.</summary>
public class HowItWorksPoint
{
    [MaxLength(120)] public string Title { get; set; } = "";
    [MaxLength(120)] public string? TitleAr { get; set; }
    [MaxLength(ProjectHowItWorks.MaxText)] public string? Text { get; set; }
    [MaxLength(ProjectHowItWorks.MaxText)] public string? TextAr { get; set; }
}
