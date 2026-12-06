import { describe, expect, it } from "vitest";
import type { ServiceId } from "@/core/services";
import { moveService, setPinned } from "@/settings/order";

const ORDER: ServiceId[] = ["claude", "chatgpt", "gemini", "perplexity"];
const SETTINGS = { order: ORDER, pinned: ["claude", "chatgpt", "gemini"] as ServiceId[] };

describe("moveService", () => {
  it("moves an AI one place, and the failover order follows", () => {
    expect(moveService(SETTINGS, "gemini", -1)).toEqual({
      order: ["claude", "gemini", "chatgpt", "perplexity"],
      pinned: ["claude", "gemini", "chatgpt"],
    });
    expect(moveService(SETTINGS, "claude", 1).pinned).toEqual(["chatgpt", "claude", "gemini"]);
  });

  it("moves an unpinned AI past a pinned one without pinning it", () => {
    expect(moveService(SETTINGS, "perplexity", -1)).toEqual({
      order: ["claude", "chatgpt", "perplexity", "gemini"],
      pinned: ["claude", "chatgpt", "gemini"],
    });
  });

  it("leaves the list as it is at either end, or for an unknown AI", () => {
    expect(moveService(SETTINGS, "claude", -1)).toBe(SETTINGS);
    expect(moveService(SETTINGS, "perplexity", 1)).toBe(SETTINGS);
    expect(moveService(SETTINGS, "grok", 1)).toBe(SETTINGS);
  });
});

describe("setPinned", () => {
  it("pins an AI where it is in the list", () => {
    const settings = { order: ORDER, pinned: ["claude", "gemini"] as ServiceId[] };
    expect(setPinned(settings, "chatgpt", true)).toEqual({
      order: ORDER,
      pinned: ["claude", "chatgpt", "gemini"],
    });
  });

  it("unpins an AI and keeps the others in order", () => {
    expect(setPinned(SETTINGS, "chatgpt", false)?.pinned).toEqual(["claude", "gemini"]);
  });

  it("refuses to unpin the last pinned AI", () => {
    expect(setPinned({ order: ORDER, pinned: ["gemini"] }, "gemini", false)).toBeUndefined();
  });

  it("changes nothing when the AI already is as asked", () => {
    expect(setPinned(SETTINGS, "claude", true)?.pinned).toEqual(SETTINGS.pinned);
  });
});
