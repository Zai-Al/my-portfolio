// Copyright (c) 2026 Zainab Alawi. All rights reserved.

using System.ComponentModel.DataAnnotations;
namespace PortfolioApi.Models;

public class Project : IOrderedEntity
{
    public int Id { get; set; }
    [Required] public string Title { get; set; } = "";
    [Required] public string Slug { get; set; } = "";
    public string Summary { get; set; } = "";
    public string Description { get; set; } = "";
    public string? Context { get; set; }   // e.g. "Senior Project · University"
    public string? MyRole { get; set; }    // what I personally did
    public List<string> Highlights { get; set; } = new();
    public List<string> Tech { get; set; } = new();
    public List<string> Screenshots { get; set; } = new(); // image URLs
    public string Icon { get; set; } = "FaProjectDiagram";
    public string? RepoUrl { get; set; }
    public string? DemoUrl { get; set; }
    public string? DemoNotes { get; set; } // e.g. demo login instructions
    public string? WebsiteUrl { get; set; } // the live site, when the project is a real website
    public string? Year { get; set; }
    public bool Featured { get; set; }
    /// <summary>Show the "view repo" button (when RepoUrl is set). Off = the URL stays in the admin only.</summary>
    public bool ShowRepo { get; set; }
    /// <summary>Show the "view demo" button (a link when DemoUrl is set, else the "coming soon" note). Off = the URL stays in the admin only.</summary>
    public bool ShowDemo { get; set; }
    /// <summary>Show the "visit website" button (when WebsiteUrl is set). Off = the URL stays in the admin only.</summary>
    public bool ShowWebsite { get; set; }
    /// <summary>Case study: the problem the project solved (optional).</summary>
    public string? Challenge { get; set; }
    /// <summary>Case study: what I took away from it (optional).</summary>
    public string? Learned { get; set; }
    /// <summary>"How it works": architecture layers and key points (optional; JSON column).</summary>
    public ProjectHowItWorks? HowItWorks { get; set; }
    public int SortOrder { get; set; }

    // Arabic versions (shown on /ar; empty = fall back to the English field).
    public string? TitleAr { get; set; }
    public string? SummaryAr { get; set; }
    public string? DescriptionAr { get; set; }
    public string? ContextAr { get; set; }
    public string? MyRoleAr { get; set; }
    public List<string> HighlightsAr { get; set; } = new();
    public string? DemoNotesAr { get; set; }
    public string? ChallengeAr { get; set; }
    public string? LearnedAr { get; set; }

    /// <summary>The repo link visitors and the AI guide may see: null unless "show repo" is ticked.</summary>
    public string? PublicRepoUrl() => ShowRepo ? RepoUrl : null;

    /// <summary>The demo link visitors and the AI guide may see: null unless "show demo" is ticked.</summary>
    public string? PublicDemoUrl() => ShowDemo ? DemoUrl : null;

    /// <summary>The website link visitors and the AI guide may see: null unless "show website" is ticked.</summary>
    public string? PublicWebsiteUrl() => ShowWebsite ? WebsiteUrl : null;

    /// <summary>Blanks the links whose "show" box is off. Only call on an untracked copy.</summary>
    public Project WithHiddenLinksRemoved()
    {
        RepoUrl = PublicRepoUrl();
        DemoUrl = PublicDemoUrl();
        WebsiteUrl = PublicWebsiteUrl();
        return this;
    }
}
