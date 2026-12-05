import { describe, expect, it } from "vitest";
import type { ServiceId } from "@/core/services";
import type { Status } from "@/core/status";
import type { StatusCache } from "@/status/cache";
import {
  chooseTarget,
  pillTarget,
  problemOf,
  stillHidden,
  switchCandidates,
} from "@/switch/target";

function cacheOf(statuses: Partial<Record<ServiceId, Status>>): StatusCache {
  return Object.fromEntries(
    Object.entries(statuses).map(([id, status]) => [id, { status, fetchedAt: 0, failures: 0 }]),
  );
}

const PINNED: ServiceId[] = ["claude", "chatgpt", "gemini"];

describe("chooseTarget", () => {
  it("takes the first working pinned AI other than the source", () => {
    const cache = cacheOf({ claude: "ok", chatgpt: "ok", gemini: "ok" });
    expect(chooseTarget("claude", PINNED, cache, [])?.service).toBe("chatgpt");
    expect(chooseTarget("chatgpt", PINNED, cache, [])?.service).toBe("claude");
  });

  it("follows the pinned order", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "ok", gemini: "ok" });
    expect(chooseTarget("claude", ["claude", "gemini", "chatgpt"], cache, [])?.service).toBe(
      "gemini",
    );
  });

  it("prefers a working AI over an earlier slow one", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "degraded", gemini: "ok" });
    expect(chooseTarget("claude", PINNED, cache, [])?.service).toBe("gemini");
  });

  it.each([
    ["slow", "degraded"],
    ["unknown", "unknown"],
  ] as const)("falls back to the first %s AI when none works", (_, status) => {
    const cache = cacheOf({ claude: "down", chatgpt: status, gemini: "down" });
    expect(chooseTarget("claude", PINNED, cache, [])?.service).toBe("chatgpt");
  });

  it("treats an AI without a cached status as unknown", () => {
    const cache = cacheOf({ claude: "down", gemini: "down" });
    expect(chooseTarget("claude", PINNED, cache, [])?.service).toBe("chatgpt");
  });

  it("finds no target when every other AI is down", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "down", gemini: "down" });
    expect(chooseTarget("claude", PINNED, cache, [])).toBeUndefined();
  });

  it("ignores AIs that are not pinned or that Algol cannot paste into", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "ok", gemini: "ok", perplexity: "ok" });
    expect(chooseTarget("claude", ["perplexity", "claude", "gemini"], cache, [])?.service).toBe(
      "gemini",
    );
    expect(chooseTarget("claude", ["claude", "perplexity"], cache, [])).toBeUndefined();
  });
});

describe("pillTarget", () => {
  it.each(["degraded", "down"] as const)("shows the pill when the source is %s", (status) => {
    const cache = cacheOf({ claude: status, chatgpt: "ok" });
    expect(pillTarget("claude", PINNED, cache, [], undefined)?.service).toBe("chatgpt");
  });

  it.each([
    ["working", { claude: "ok", chatgpt: "ok" }],
    ["unknown", { claude: "unknown", chatgpt: "ok" }],
    ["not checked yet", { chatgpt: "ok" }],
  ] as const)("hides the pill when the source is %s", (_, statuses) => {
    expect(pillTarget("claude", PINNED, cacheOf(statuses), [], undefined)).toBeUndefined();
  });

  it("hides the pill when there is no target", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "down", gemini: "down" });
    expect(pillTarget("claude", PINNED, cache, [], undefined)).toBeUndefined();
  });

  it("stays hidden for the status the user hid it on", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "ok" });
    expect(pillTarget("claude", PINNED, cache, [], "down")).toBeUndefined();
    expect(pillTarget("claude", PINNED, cache, [], "degraded")?.service).toBe("chatgpt");
  });
});

describe("stillHidden", () => {
  it("keeps the pill hidden while the status stays the same", () => {
    expect(stillHidden("down", "down")).toBe("down");
  });

  it("ends hiding once the status changes, even if it changes back later", () => {
    expect(stillHidden("down", undefined)).toBeUndefined();
    expect(stillHidden("down", "limit")).toBeUndefined();
    expect(stillHidden(undefined, "down")).toBeUndefined();
  });
});

describe("switchCandidates", () => {
  it("lists the pinned AIs Algol can paste into, in order, except the source and those down", () => {
    const cache = cacheOf({ claude: "ok", chatgpt: "down", gemini: "degraded", perplexity: "ok" });
    const pinned: ServiceId[] = ["perplexity", "gemini", "claude", "chatgpt"];
    expect(switchCandidates("claude", pinned, cache, []).map((site) => site.service)).toEqual([
      "gemini",
    ]);
    expect(switchCandidates("chatgpt", pinned, cache, []).map((site) => site.service)).toEqual([
      "gemini",
      "claude",
    ]);
  });
});

describe("usage limits", () => {
  const cache = cacheOf({ claude: "ok", chatgpt: "ok", gemini: "ok" });

  it("skip an AI whose limit the user has reached", () => {
    expect(chooseTarget("claude", PINNED, cache, ["chatgpt"])?.service).toBe("gemini");
    expect(switchCandidates("gemini", PINNED, cache, ["claude"]).map((s) => s.service)).toEqual([
      "chatgpt",
    ]);
    expect(chooseTarget("claude", PINNED, cache, ["chatgpt", "gemini"])).toBeUndefined();
  });

  it("show the pill on the limited AI, before its status", () => {
    const slow = cacheOf({ claude: "degraded", chatgpt: "ok" });
    expect(problemOf("claude", slow, ["claude"])).toBe("limit");
    expect(problemOf("claude", slow, [])).toBe("degraded");
    expect(problemOf("claude", cache, [])).toBeUndefined();
    expect(pillTarget("claude", PINNED, cache, ["claude"], undefined)?.service).toBe("chatgpt");
    expect(pillTarget("claude", PINNED, cache, ["claude"], "limit")).toBeUndefined();
    expect(pillTarget("claude", PINNED, slow, ["claude"], "degraded")?.service).toBe("chatgpt");
  });
});
