// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "@/lib/analytics";

const g = globalThis as { umami?: { track: (e: string, d?: object) => void } };

describe("track (Umami custom events)", () => {
  afterEach(() => delete g.umami);

  it("does nothing while Umami isn't on the page", () => {
    expect(() => track("cv-download", { from: "contact" })).not.toThrow();
  });

  it("sends the event and its details to Umami", () => {
    g.umami = { track: vi.fn() };
    track("project-link", { slug: "my-project", kind: "repo" });
    track("ai-question");
    expect(g.umami.track).toHaveBeenCalledWith("project-link", {
      slug: "my-project",
      kind: "repo",
    });
    expect(g.umami.track).toHaveBeenCalledWith("ai-question", undefined);
  });

  it("never lets an analytics error break the page", () => {
    g.umami = {
      track: () => {
        throw new Error("blocked");
      },
    };
    expect(() => track("ai-question")).not.toThrow();
  });
});
