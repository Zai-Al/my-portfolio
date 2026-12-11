// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Builds portfolio.postman_collection.json: the live API check that Newman runs against the
// deployed site (.github/workflows/api-check.yml). Edit this file, then run
//   node tests/api/build-collection.mjs
// and commit both files. The JSON is what Postman and Newman open.
//
// Read-only on purpose: never /api/ask, /api/contact or the email reveal (they cost AI quota,
// fill the inbox or spend Turnstile checks). Admin endpoints are only called without a token.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// --- What the checks expect ------------------------------------------------------------

/** Public content lists: the fields every item must have (the …Ar ones are the Arabic twins),
 * the Arabic field that should hold Arabic text, and whether an empty list is a failure. */
const CONTENT = [
  {
    path: "projects",
    fields: ["id", "slug", "title", "titleAr", "summary", "summaryAr", "description", "descriptionAr", "tech", "sortOrder"],
    arabic: "titleAr",
    required: true,
  },
  {
    path: "experiences",
    fields: ["id", "role", "roleAr", "company", "companyAr", "summary", "summaryAr", "bullets", "bulletsAr", "startDate", "sortOrder"],
    arabic: "roleAr",
    required: true,
  },
  {
    path: "skill-categories",
    fields: ["id", "name", "nameAr", "skills", "sortOrder"],
    arabic: "nameAr",
    required: true,
  },
  {
    path: "skills",
    fields: ["id", "name", "nameAr", "skillCategoryId", "sortOrder"],
    arabic: "nameAr",
    required: true,
  },
  {
    path: "certifications",
    fields: ["id", "name", "nameAr", "issuer", "issuerAr", "sortOrder"],
    arabic: "issuerAr", // certificate names often stay in English (empty nameAr falls back)
    required: false,
  },
  {
    path: "education",
    fields: ["id", "institution", "institutionAr", "degree", "degreeAr", "sortOrder"],
    arabic: "institutionAr",
    required: false,
  },
  {
    path: "guides",
    fields: ["id", "title", "titleAr", "answer", "keywords", "sortOrder"],
    arabic: "titleAr",
    required: false,
  },
];

const SETTINGS_FIELDS = ["fullName", "fullNameAr", "headline", "headlineAr", "bio", "bioAr", "hasEmail"];

/** Every admin-only endpoint. Mirrors WriteEndpoints in
 * tests/PortfolioApi.Tests/AuthorizationTests.cs (plus POST /api/translate): keep them in step. */
const CONTENT_TABLES = ["experiences", "projects", "skill-categories", "skills", "certifications", "education", "guides"];
const ADMIN_ENDPOINTS = [
  ...CONTENT_TABLES.flatMap((t) => [
    ["POST", `/api/${t}`],
    ["PUT", `/api/${t}/999`],
    ["DELETE", `/api/${t}/999`],
    ["PUT", `/api/${t}/order`],
    ["GET", `/api/${t}/full`],
  ]),
  ["PUT", "/api/site-settings"],
  ["GET", "/api/site-settings/full"],
  ["GET", "/api/contact"],
  ["PATCH", "/api/contact/999"],
  ["DELETE", "/api/contact/999"],
  ["POST", "/api/knowledge/reindex"],
  ["GET", "/api/knowledge/status"],
  ["GET", "/api/system-log"],
  ["PATCH", "/api/system-log/999"],
  ["DELETE", "/api/system-log/999"],
  ["DELETE", "/api/system-log/resolved"],
  ["GET", "/api/status"],
  ["POST", "/api/status/checks/database"],
  ["GET", "/api/status/github"],
  ["GET", "/api/status/github/runs/1/failures"],
  ["GET", "/api/status/visitors"],
  ["GET", "/api/status/ai-usage"],
  ["POST", "/api/translate"],
];

const OTHER_ORIGIN = "https://not-the-portfolio.example";

// --- Helpers that build Postman items ----------------------------------------------------

/** Postman wants scripts as an array of lines. */
const script = (listen, code) => ({
  listen,
  script: { type: "text/javascript", exec: code.trim().split("\n") },
});

/** A URL with Postman's {{variables}} in it, split the way the Postman app saves it. */
function url(raw) {
  const [base, ...rest] = raw.split("/");
  return { raw, host: [base], path: rest.filter(Boolean) };
}

function request(name, method, rawUrl, { headers = {}, body, tests, prerequest } = {}) {
  const item = {
    name,
    request: {
      method,
      header: Object.entries(headers).map(([key, value]) => ({ key, value })),
      url: url(rawUrl),
    },
    event: [],
  };
  if (body !== undefined)
    item.request.body = { mode: "raw", raw: body, options: { raw: { language: "json" } } };
  if (prerequest) item.event.push(script("prerequest", prerequest));
  if (tests) item.event.push(script("test", tests));
  return item;
}

const folder = (name, description, item, tests) => ({
  name,
  description,
  item,
  ...(tests ? { event: [script("test", tests)] } : {}),
});

// Shared snippets, pasted into the scripts that need them.
const ARABIC = String.raw`const hasArabic = (s) => typeof s === "string" && /[\u0600-\u06FF]/.test(s);`;
const EMAIL = String.raw`const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;`;

// --- The checks ----------------------------------------------------------------------------

const health = folder("Health", "The API is up and reaches its database.", [
  request("GET /health is Healthy", "GET", "{{apiUrl}}/health", {
    tests: `
pm.test("200 Healthy", () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.text()).to.eql("Healthy");
});`,
  }),
]);

const contentRequests = CONTENT.map((c) =>
  request(`GET /api/${c.path}`, "GET", `{{apiUrl}}/api/${c.path}`, {
    tests: `
${ARABIC}
const fields = ${JSON.stringify(c.fields)};
pm.test("200 with a JSON list", () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an("array");
});
const items = pm.response.json();
${c.required ? `pm.test("the list is not empty", () => pm.expect(items.length).to.be.above(0));` : ""}
pm.test("every item has the expected fields, Arabic twins included", () => {
  items.forEach((item) => pm.expect(item, "item " + item.id).to.include.all.keys(fields));
});
if (items.length > 0) {
  pm.test("${c.arabic} holds Arabic text", () => {
    pm.expect(items.some((item) => hasArabic(item.${c.arabic}))).to.be.true;
  });
}
${
  c.path === "projects"
    ? `
pm.test("a link whose show box is off is not public", () => {
  items.forEach((p) => {
    if (!p.showRepo) pm.expect(p.repoUrl, p.slug + " repoUrl").to.not.be.ok;
    if (!p.showDemo) pm.expect(p.demoUrl, p.slug + " demoUrl").to.not.be.ok;
    if (!p.showWebsite) pm.expect(p.websiteUrl, p.slug + " websiteUrl").to.not.be.ok;
  });
});
if (items.length > 0) {
  pm.collectionVariables.set("projectId", items[0].id);
  pm.collectionVariables.set("projectSlug", items[0].slug);
}`
    : ""
}`,
  }),
);

const content = folder("Public content", "Every public read answers with the shape the site expects, Arabic fields included.", [
  ...contentRequests,
  request("GET /api/projects/{id}", "GET", "{{apiUrl}}/api/projects/{{projectId}}", {
    tests: `
pm.test("200 with the same project", () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().id).to.eql(Number(pm.collectionVariables.get("projectId")));
});`,
  }),
  request("GET /api/ask/status", "GET", "{{apiUrl}}/api/ask/status", {
    tests: `
const s = pm.response.json();
pm.test("200 with only yes/no and the reset time (no counts)", () => {
  pm.response.to.have.status(200);
  pm.expect(Object.keys(s).sort()).to.eql(["available", "resetsAt"]);
  pm.expect(s.available).to.be.a("boolean");
  pm.expect(Date.parse(s.resetsAt), "resetsAt is a time").to.not.be.NaN;
});`,
  }),
  request("GET /api/projects/{unknown id} is 404", "GET", "{{apiUrl}}/api/projects/999999", {
    tests: `pm.test("404", () => pm.response.to.have.status(404));`,
  }),
  request("GET /api/site-settings", "GET", "{{apiUrl}}/api/site-settings", {
    tests: `
${ARABIC}
${EMAIL}
const s = pm.response.json();
pm.test("200 with the expected fields", () => {
  pm.response.to.have.status(200);
  pm.expect(s).to.include.all.keys(${JSON.stringify(SETTINGS_FIELDS)});
});
pm.test("the Arabic name holds Arabic text", () => pm.expect(hasArabic(s.fullNameAr)).to.be.true);
pm.test("no email or phone in the public settings", () => {
  pm.expect(s.email, "email").to.not.be.ok;
  pm.expect(s.phone, "phone").to.not.be.ok;
  pm.expect(emailPattern.test(pm.response.text()), "an email address somewhere in the answer").to.be.false;
});`,
  }),
]);

const admin = folder(
  "Admin endpoints refuse visitors",
  "Without a token every admin endpoint answers 401. Mirrors WriteEndpoints in AuthorizationTests.cs.",
  ADMIN_ENDPOINTS.map(([method, path]) =>
    request(`${method} ${path}`, method, `{{apiUrl}}${path}`, {
      ...(["POST", "PUT", "PATCH"].includes(method)
        ? { headers: { "Content-Type": "application/json" }, body: "{}" }
        : {}),
    }),
  ),
  `pm.test("401 without a token", () => pm.response.to.have.status(401));`,
);

const cors = folder("CORS", "The API lets the live site call it and nobody else.", [
  request("The site's origin is allowed", "GET", "{{apiUrl}}/api/skills", {
    headers: { Origin: "{{siteUrl}}" },
    tests: `
pm.test("Access-Control-Allow-Origin is the site", () => {
  pm.expect(pm.response.headers.get("Access-Control-Allow-Origin")).to.eql(pm.environment.get("siteUrl"));
});`,
  }),
  request("The site's preflight is allowed", "OPTIONS", "{{apiUrl}}/api/site-settings", {
    headers: { Origin: "{{siteUrl}}", "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "authorization,content-type" },
    tests: `
pm.test("204 and the site may send PUT", () => {
  pm.response.to.have.status(204);
  pm.expect(pm.response.headers.get("Access-Control-Allow-Origin")).to.eql(pm.environment.get("siteUrl"));
  pm.expect(pm.response.headers.get("Access-Control-Allow-Methods") || "").to.include("PUT");
});`,
  }),
  request("Another origin is refused", "GET", "{{apiUrl}}/api/skills", {
    headers: { Origin: OTHER_ORIGIN },
    tests: `pm.test("no Access-Control-Allow-Origin", () => pm.expect(pm.response.headers.has("Access-Control-Allow-Origin")).to.be.false);`,
  }),
  request("Another origin's preflight is refused", "OPTIONS", "{{apiUrl}}/api/site-settings", {
    headers: { Origin: OTHER_ORIGIN, "Access-Control-Request-Method": "PUT" },
    tests: `pm.test("no Access-Control-Allow-Origin", () => pm.expect(pm.response.headers.has("Access-Control-Allow-Origin")).to.be.false);`,
  }),
]);

const apiHeaders = folder("API security headers", "Every API answer carries its security headers.", [
  request("GET /api/projects has the headers", "GET", "{{apiUrl}}/api/projects", {
    tests: `
const h = (name) => pm.response.headers.get(name) || "";
pm.test("CSP frame-ancestors 'none'", () => pm.expect(h("Content-Security-Policy")).to.include("frame-ancestors 'none'"));
pm.test("HSTS", () => pm.expect(h("Strict-Transport-Security")).to.match(/max-age=\\d{8,}/));
pm.test("X-Frame-Options DENY", () => pm.expect(h("X-Frame-Options")).to.eql("DENY"));
pm.test("X-Content-Type-Options nosniff", () => pm.expect(h("X-Content-Type-Options")).to.eql("nosniff"));`,
  }),
]);

const SITE_HEADERS = `
const h = (name) => pm.response.headers.get(name) || "";
pm.test("200", () => pm.response.to.have.status(200));
pm.test("CSP with frame-ancestors 'none'", () => {
  pm.expect(h("Content-Security-Policy")).to.include("default-src 'self'");
  pm.expect(h("Content-Security-Policy")).to.include("frame-ancestors 'none'");
});
pm.test("HSTS for at least a year", () => {
  const maxAge = Number((h("Strict-Transport-Security").match(/max-age=(\\d+)/) || [])[1]);
  pm.expect(maxAge).to.be.at.least(31536000);
});
pm.test("X-Frame-Options DENY", () => pm.expect(h("X-Frame-Options")).to.eql("DENY"));
pm.test("X-Content-Type-Options nosniff", () => pm.expect(h("X-Content-Type-Options")).to.eql("nosniff"));`;

const site = folder("Site", "The live site: security headers, the admin kept out of search engines, robots.txt and sitemap.xml.", [
  request("Home page (English)", "GET", "{{siteUrl}}/", { tests: SITE_HEADERS }),
  request("Home page (Arabic)", "GET", "{{siteUrl}}/ar", {
    tests: `${SITE_HEADERS}
pm.test("right-to-left Arabic page", () => pm.expect(pm.response.text()).to.match(/<html[^>]*dir="rtl"/));`,
  }),
  request("A project page", "GET", "{{siteUrl}}/projects/{{projectSlug}}", { tests: SITE_HEADERS }),
  request("/admin is noindex", "GET", "{{siteUrl}}/admin", {
    tests: `${SITE_HEADERS}
pm.test("robots meta says noindex", () => {
  pm.expect(pm.response.text()).to.match(/<meta name="robots" content="[^"]*noindex/);
});`,
  }),
  request("robots.txt", "GET", "{{siteUrl}}/robots.txt", {
    tests: `
const text = pm.response.text();
pm.test("200", () => pm.response.to.have.status(200));
pm.test("keeps /admin and /api/ out", () => {
  pm.expect(text).to.include("Disallow: /admin");
  pm.expect(text).to.include("Disallow: /api/");
});
pm.test("points to the sitemap", () => pm.expect(text).to.include("Sitemap: " + pm.environment.get("siteUrl") + "/sitemap.xml"));`,
  }),
  request("sitemap.xml", "GET", "{{siteUrl}}/sitemap.xml", {
    tests: `
const text = pm.response.text();
pm.test("200 XML", () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.headers.get("Content-Type")).to.include("xml");
});
pm.test("lists the site in both languages", () => {
  pm.expect(text).to.include("<urlset");
  pm.expect(text).to.include("<loc>" + pm.environment.get("siteUrl"));
  pm.expect(text).to.include('hreflang="ar"');
});`,
  }),
]);

const collection = {
  info: {
    name: "Portfolio live API check",
    description:
      "Copyright (c) 2026 Zainab Alawi. All rights reserved.\n\n" +
      "Read-only checks against the live API and site. Generated by tests/api/build-collection.mjs: edit that file, not this one.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [health, content, admin, cors, apiHeaders, site],
  variable: [
    { key: "projectId", value: "" },
    { key: "projectSlug", value: "" },
  ],
};

const out = fileURLToPath(new URL("./portfolio.postman_collection.json", import.meta.url));
writeFileSync(out, JSON.stringify(collection, null, 2) + "\n");
console.log(`Wrote ${out}`);
