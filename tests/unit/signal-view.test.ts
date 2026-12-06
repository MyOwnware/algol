import { describe, expect, it } from "vitest";
import type { StatusCache } from "@/status/cache";
import { ERROR_LIFETIME, type PageSignals } from "@/signals/store";
import { limitedServices, pageOnlyErrors, signalOf, withPageErrors } from "@/signals/view";

const NOW = 1_000_000;
const entry = (status: "ok" | "degraded" | "down" | "unknown") => ({
  status,
  fetchedAt: 5,
  failures: 0,
});

describe("withPageErrors", () => {
  const cache: StatusCache = {
    claude: entry("ok"),
    chatgpt: entry("down"),
    gemini: entry("unknown"),
  };
  const errors: PageSignals = {
    claude: { error: { seenAt: NOW } },
    chatgpt: { error: { seenAt: NOW } },
    gemini: { error: { seenAt: NOW } },
    perplexity: { error: { seenAt: NOW } },
  };

  it("makes an AI whose page showed an error at least slow", () => {
    expect(withPageErrors(cache, errors, NOW)).toEqual({
      claude: entry("degraded"),
      chatgpt: entry("down"),
      gemini: entry("degraded"),
      perplexity: { status: "degraded", fetchedAt: NOW, failures: 0 },
    });
  });

  it("makes an AI slow when its feed has never answered", () => {
    expect(withPageErrors({}, { claude: { error: { seenAt: NOW } } }, NOW)).toEqual({
      claude: { status: "degraded", fetchedAt: NOW, failures: 0 },
    });
  });

  it("names the AIs whose only problem is an error on their chat page", () => {
    const feeds: StatusCache = {
      claude: entry("ok"),
      chatgpt: entry("degraded"),
      gemini: entry("down"),
    };
    const signals: PageSignals = { ...errors, grok: { limit: { seenAt: NOW } } };
    expect(pageOnlyErrors(feeds, signals, NOW)).toEqual(["claude", "perplexity"]);
    expect(pageOnlyErrors(feeds, signals, NOW + ERROR_LIFETIME)).toEqual([]);
  });

  it("leaves the status alone once the error has run out, and for a limit", () => {
    const limited: PageSignals = { claude: { limit: { seenAt: NOW } } };
    expect(withPageErrors(cache, errors, NOW + ERROR_LIFETIME)).toEqual(cache);
    expect(withPageErrors(cache, limited, NOW)).toEqual(cache);
  });
});

describe("signalOf and limitedServices", () => {
  const signals: PageSignals = {
    claude: { limit: { seenAt: NOW, resetAt: NOW + 10 } },
    gemini: { warning: { seenAt: NOW } },
  };

  it("give the active signal of one kind and the limited AIs", () => {
    expect(signalOf(signals, "claude", "limit", NOW)).toEqual({ seenAt: NOW, resetAt: NOW + 10 });
    expect(signalOf(signals, "claude", "limit", NOW + 10)).toBeUndefined();
    expect(signalOf(signals, "gemini", "limit", NOW)).toBeUndefined();
    expect(limitedServices(signals, NOW)).toEqual(["claude"]);
    expect(limitedServices(signals, NOW + 10)).toEqual([]);
  });
});
