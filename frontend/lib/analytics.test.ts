// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { afterEach, describe, expect, it, vi } from "vitest";
import { eventPath, shouldCount, track } from "@/lib/analytics";

const g = globalThis as { goatcounter?: { count: (vars: object) => void } };

describe("track (GoatCounter custom events)", () => {
  afterEach(() => delete g.goatcounter);

  it("does nothing while GoatCounter isn't on the page", () => {
    expect(() => track("cv-download", { from: "contact" })).not.toThrow();
  });

  it("sends the event with its details in its name", () => {
    g.goatcounter = { count: vi.fn() };
    track("project-link", { slug: "my-project", kind: "repo" });
    track("ai-question");
    expect(g.goatcounter.count).toHaveBeenCalledWith({
      path: "project-link:my-project:repo",
      title: "project-link",
      event: true,
    });
    expect(g.goatcounter.count).toHaveBeenCalledWith({
      path: "ai-question",
      title: "ai-question",
      event: true,
    });
  });

  it("never lets an analytics error break the page", () => {
    g.goatcounter = {
      count: () => {
        throw new Error("blocked");
      },
    };
    expect(() => track("ai-question")).not.toThrow();
  });
});

describe("eventPath", () => {
  it("joins the name and details with colons, in order", () => {
    expect(eventPath("terminal-command", { command: "whoami" })).toBe("terminal-command:whoami");
    expect(eventPath("ai-question")).toBe("ai-question");
  });
});

describe("shouldCount (which visits count)", () => {
  it("counts the live site only, once its address is known", () => {
    expect(shouldCount({ hostname: "me.vercel.app", productionHost: "me.vercel.app" })).toBe(true);
    expect(
      shouldCount({ hostname: "me-git-dev.vercel.app", productionHost: "me.vercel.app" })
    ).toBe(false);
  });

  it("never counts a browser that asks not to be tracked", () => {
    expect(
      shouldCount({ hostname: "me.vercel.app", productionHost: "me.vercel.app", doNotTrack: "1" })
    ).toBe(false);
  });
});
