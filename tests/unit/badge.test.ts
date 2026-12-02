import { describe, expect, it } from "vitest";
import type { Status } from "@/core/status";
import { badgeFor } from "@/status/badge";
import type { StatusCache } from "@/status/cache";

function cacheOf(statuses: Partial<Record<"claude" | "chatgpt" | "gemini", Status>>): StatusCache {
  return Object.fromEntries(
    Object.entries(statuses).map(([id, status]) => [id, { status, fetchedAt: 0, failures: 0 }]),
  );
}

const pinned = ["claude", "chatgpt", "gemini"] as const;

describe("badgeFor", () => {
  it("shows no text and green when all pinned services work", () => {
    expect(badgeFor(cacheOf({ claude: "ok", chatgpt: "ok", gemini: "ok" }), pinned)).toEqual({
      text: "",
      color: "#15803D",
      title: "Claude: Working · ChatGPT: Working · Gemini: Working",
    });
  });

  it("counts one service that is down", () => {
    expect(badgeFor(cacheOf({ claude: "down", chatgpt: "ok", gemini: "ok" }), pinned)).toEqual({
      text: "1",
      color: "#B42318",
      title: "Claude: Down · ChatGPT: Working · Gemini: Working",
    });
  });

  it("counts degraded and down services and uses the worst colour", () => {
    const badge = badgeFor(
      cacheOf({ claude: "degraded", chatgpt: "down", gemini: "unknown" }),
      pinned,
    );
    expect(badge.text).toBe("2");
    expect(badge.color).toBe("#B42318");
    expect(badge.title).toBe("Claude: Slow / some errors · ChatGPT: Down · Gemini: Unknown");
  });

  it("shows grey without a count when a status is unknown", () => {
    const badge = badgeFor(cacheOf({ claude: "ok", chatgpt: "unknown", gemini: "ok" }), pinned);
    expect(badge).toMatchObject({ text: "", color: "#71716B" });
  });

  it("uses amber when the worst status is degraded", () => {
    expect(badgeFor(cacheOf({ claude: "degraded" }), ["claude"]).color).toBe("#A15C07");
  });

  it("treats pinned services without a cached status as unknown", () => {
    expect(badgeFor({}, ["grok"])).toEqual({ text: "", color: "#71716B", title: "Grok: Unknown" });
  });

  it("ignores services that are not pinned and follows the pinned order", () => {
    const badge = badgeFor(cacheOf({ claude: "down", chatgpt: "ok", gemini: "ok" }), [
      "gemini",
      "chatgpt",
    ]);
    expect(badge).toEqual({
      text: "",
      color: "#15803D",
      title: "Gemini: Working · ChatGPT: Working",
    });
  });
});
