// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Shapes of the data the ASP.NET API returns (camelCase JSON).

export type Experience = {
  id: number;
  company: string;
  role: string;
  department: string | null;
  location: string | null;
  startDate: string;
  endDate: string | null; // null = present
  summary: string;
  bullets: string[];
  tech: string[];
  icon: string; // react-icons component name
  proofImageUrl: string | null;
  sortOrder: number;
  // Arabic versions, shown on /ar (null / empty = the English field is shown).
  companyAr: string | null;
  roleAr: string | null;
  departmentAr: string | null;
  locationAr: string | null;
  summaryAr: string | null;
  bulletsAr: string[];
};

export type Education = {
  id: number;
  institution: string;
  degree: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
  awards: string[];
  icon: string;
  sortOrder: number;
  institutionAr: string | null;
  degreeAr: string | null;
  locationAr: string | null;
  awardsAr: string[];
};

export type Certification = {
  id: number;
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate: string | null;
  credentialId: string | null;
  credentialUrl: string | null;
  imageUrl: string | null;
  icon: string;
  sortOrder: number;
  nameAr: string | null;
  issuerAr: string | null;
};

export type Skill = {
  id: number;
  name: string;
  skillCategoryId: number;
  icon: string;
  includes: string[];
  sortOrder: number;
  nameAr: string | null;
  includesAr: string[];
};

export type SkillCategory = {
  id: number;
  name: string;
  icon: string;
  sortOrder: number;
  skills: Skill[];
  nameAr: string | null;
};

/** One box in a project's "How it works" diagram (top to bottom). */
export type HowItWorksLayer = {
  name: string;
  nameAr: string | null;
  /** Where it runs, e.g. "Vercel". */
  host: string | null;
  role: string | null;
  roleAr: string | null;
  /** The label on the arrow from the layer above, e.g. "JSON over HTTPS". */
  link: string | null;
  linkAr: string | null;
  /** Outside services this layer uses. */
  services: string[];
  servicesAr: string[];
};

/** One card under the diagram, e.g. a security measure. */
export type HowItWorksPoint = {
  title: string;
  titleAr: string | null;
  text: string | null;
  textAr: string | null;
};

/** A project's "How it works" section, edited in the admin's project form. */
export type ProjectHowItWorks = {
  intro: string | null;
  introAr: string | null;
  layers: HowItWorksLayer[];
  /** Empty = the site's default heading ("Security"). */
  pointsHeading: string | null;
  pointsHeadingAr: string | null;
  points: HowItWorksPoint[];
};

export type Project = {
  id: number;
  title: string;
  slug: string;
  summary: string;
  description: string;
  context: string | null;
  myRole: string | null;
  highlights: string[];
  tech: string[];
  screenshots: string[];
  icon: string;
  repoUrl: string | null;
  demoUrl: string | null;
  demoNotes: string | null;
  websiteUrl: string | null;
  year: string | null;
  featured: boolean;
  /** Show the "view repo" button (when repoUrl is set). */
  showRepo: boolean;
  /** Show the "view demo" button (a link when demoUrl is set, else the "coming soon" note). */
  showDemo: boolean;
  /** Show the "visit website" button (when websiteUrl is set). */
  showWebsite: boolean;
  /** Case study: the problem the project solved. */
  challenge: string | null;
  /** Case study: what I took away from it. */
  learned: string | null;
  /** "How it works": architecture layers and key points (null = not filled in). */
  howItWorks: ProjectHowItWorks | null;
  sortOrder: number;
  titleAr: string | null;
  summaryAr: string | null;
  descriptionAr: string | null;
  contextAr: string | null;
  myRoleAr: string | null;
  highlightsAr: string[];
  demoNotesAr: string | null;
  challengeAr: string | null;
  learnedAr: string | null;
};

export type Guide = {
  id: number;
  title: string;
  answer: string;
  keywords: string[];
  sortOrder: number;
  titleAr: string | null;
};

export type ContactMessage = {
  id: number;
  name: string;
  email: string;
  subject: string | null;
  message: string;
  receivedAt: string;
  read: boolean;
};

export type SiteSettings = {
  id: number;
  fullName: string | null;
  headline: string | null;
  bio: string | null;
  location: string | null;
  availability: string | null;
  /** Admin only: the public read always sends null (see hasEmail and the "Show email" button). */
  phone: string | null;
  /** Admin only: the public read always sends null (see hasEmail and the "Show email" button). */
  email: string | null;
  linkedInUrl: string | null;
  githubUrl: string | null;
  cvUrl: string | null;
  profileImageUrl: string | null;
  heroQuote: string | null;
  softSkills: string[];
  spokenLanguages: string[];
  /** What search results and link previews show; empty = the first sentence of the bio. */
  seoDescription: string | null;
  // Arabic versions, shown on /ar (null / empty = the English field is shown).
  fullNameAr: string | null;
  headlineAr: string | null;
  bioAr: string | null;
  locationAr: string | null;
  availabilityAr: string | null;
  heroQuoteAr: string | null;
  softSkillsAr: string[];
  spokenLanguagesAr: string[];
  seoDescriptionAr: string | null;
  /** Set by the API: an email exists and can be revealed after the spam check. */
  hasEmail: boolean;
};

export const emptySiteSettings: SiteSettings = {
  id: 1,
  fullName: null,
  headline: null,
  bio: null,
  location: null,
  availability: null,
  phone: null,
  email: null,
  linkedInUrl: null,
  githubUrl: null,
  cvUrl: null,
  profileImageUrl: null,
  heroQuote: null,
  softSkills: [],
  spokenLanguages: [],
  seoDescription: null,
  fullNameAr: null,
  headlineAr: null,
  bioAr: null,
  locationAr: null,
  availabilityAr: null,
  heroQuoteAr: null,
  softSkillsAr: [],
  spokenLanguagesAr: [],
  seoDescriptionAr: null,
  hasEmail: false,
};

/** One distinct problem the API logged (admin System log). Repeats only bump count / lastSeen. */
export type SystemLogEntry = {
  id: number;
  level: "Warning" | "Error" | "Critical";
  source: string;
  message: string;
  exceptionType: string | null;
  stackTrace: string | null;
  count: number;
  firstSeen: string;
  lastSeen: string;
  /** Which copy of the API logged it: "render" (live) or "local"; null for older rows. */
  origin: string | null;
  resolved: boolean;
};
