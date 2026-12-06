import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { answerSignal, expireSignals } from "@/signals/answer";
import {
  ERROR_LIFETIME,
  LIMIT_LIFETIME,
  WARNING_LIFETIME,
  activeSignals,
  afterAnswer,
  nextExpiry,
  pageSignalsItem,
  withSignal,
  type PageSignals,
} from "@/signals/store";

const NOW = 1_000_000;
const CLAUDE = { url: "https://claude.ai/chat/1", tab: { id: 3 } };

beforeEach(() => {
  fakeBrowser.reset();
});

describe("withSignal", () => {
  it("keeps only the kind, the reset time, the count and when it was seen", () => {
    const signals = withSignal(
      {},
      "claude",
      { kind: "warning", resetAt: NOW + 5, remaining: 2 },
      NOW,
    );
    expect(signals).toEqual({
      claude: { warning: { seenAt: NOW, resetAt: NOW + 5, remaining: 2 } },
    });
  });

  it("keeps an error, a limit and a warning apart, and drops what has run out", () => {
    const old: PageSignals = { gemini: { error: { seenAt: NOW - ERROR_LIFETIME } } };
    let signals = withSignal(old, "claude", { kind: "error" }, NOW);
    signals = withSignal(signals, "claude", { kind: "warning" }, NOW);
    signals = withSignal(signals, "chatgpt", { kind: "limit" }, NOW);
    expect(signals).toEqual({
      claude: { error: { seenAt: NOW }, warning: { seenAt: NOW } },
      chatgpt: { limit: { seenAt: NOW } },
    });
  });

  it("drops the warning once the limit is reached", () => {
    const warned = withSignal({}, "claude", { kind: "warning" }, NOW);
    expect(withSignal(warned, "claude", { kind: "limit" }, NOW)).toEqual({
      claude: { limit: { seenAt: NOW } },
    });
  });
});

describe("activeSignals", () => {
  it.each([
    ["an error", { error: { seenAt: NOW } }, ERROR_LIFETIME],
    ["a limit without a reset time", { limit: { seenAt: NOW } }, LIMIT_LIFETIME],
    ["a warning without a reset time", { warning: { seenAt: NOW } }, WARNING_LIFETIME],
    ["a limit", { limit: { seenAt: NOW, resetAt: NOW + 5 } }, 5],
    ["a warning", { warning: { seenAt: NOW, resetAt: NOW + 7 } }, 7],
  ])("keeps %s until it runs out", (_, kinds, lifetime) => {
    const signals: PageSignals = { claude: kinds };
    expect(activeSignals(signals, NOW + lifetime - 1)).toEqual(signals);
    expect(activeSignals(signals, NOW + lifetime)).toEqual({});
    expect(nextExpiry(signals)).toBe(NOW + lifetime);
  });

  it("has no next expiry without signals", () => {
    expect(nextExpiry({})).toBeUndefined();
  });
});

describe("afterAnswer", () => {
  it("ends the site's error and limit, and keeps its warning and other sites", () => {
    const signals: PageSignals = {
      claude: { error: { seenAt: NOW }, limit: { seenAt: NOW }, warning: { seenAt: NOW } },
      gemini: { error: { seenAt: NOW } },
    };
    expect(afterAnswer(signals, "claude", NOW)).toEqual({
      claude: { warning: { seenAt: NOW } },
      gemini: { error: { seenAt: NOW } },
    });
  });
});

describe("answerSignal", () => {
  it("stores a signal under the sender's site and returns it", async () => {
    const reply = await answerSignal(
      { type: "pageSignal", signal: { kind: "error" } },
      CLAUDE,
      NOW,
    );
    const expected = { claude: { error: { seenAt: NOW } } };
    expect(reply).toEqual(expected);
    expect(await pageSignalsItem.getValue()).toEqual(expected);
  });

  it("ends the error once the site answers", async () => {
    await answerSignal({ type: "pageSignal", signal: { kind: "error" } }, CLAUDE, NOW);
    expect(await answerSignal({ type: "answered" }, CLAUDE, NOW)).toEqual({});
    expect(await pageSignalsItem.getValue()).toEqual({});
  });

  it.each([
    ["another site", { url: "https://example.com/", tab: { id: 3 } }],
    ["a sender without a tab", { url: "https://claude.ai/" }],
  ])("ignores %s", async (_, sender) => {
    const message = { type: "pageSignal", signal: { kind: "error" } } as const;
    expect(await answerSignal(message, sender, NOW)).toBeUndefined();
    expect(await pageSignalsItem.getValue()).toEqual({});
  });
});

describe("answerSignal with detection off", () => {
  it("keeps no signal, and still clears one on an answer", async () => {
    await pageSignalsItem.setValue({ claude: { error: { seenAt: NOW } } });
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, detection: false });
    const signal = { type: "pageSignal", signal: { kind: "limit" } } as const;
    expect(await answerSignal(signal, CLAUDE, NOW)).toBeUndefined();
    expect(await answerSignal({ type: "answered" }, CLAUDE, NOW)).toEqual({});
  });
});

describe("expireSignals", () => {
  it("removes what has run out", async () => {
    await pageSignalsItem.setValue({ claude: { error: { seenAt: NOW } } });
    expect(await expireSignals(NOW + ERROR_LIFETIME)).toEqual({});
    expect(await pageSignalsItem.getValue()).toEqual({});
  });

  it("writes nothing when nothing has run out", async () => {
    const signals = { claude: { error: { seenAt: NOW } } };
    await pageSignalsItem.setValue(signals);
    let writes = 0;
    const stop = pageSignalsItem.watch(() => (writes += 1));
    expect(await expireSignals(NOW)).toEqual(signals);
    stop();
    expect(writes).toBe(0);
  });
});
