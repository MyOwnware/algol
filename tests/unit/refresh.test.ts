import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { pageSignalsItem } from "@/signals/store";
import { statusCacheItem } from "@/status/cache";
import type { FetchOutcome } from "@/status/fetch";
import { currentBadge, refreshStatus } from "@/status/refresh";
import { getMessage } from "../helpers/messages";

const NOW = Date.parse("2026-12-02T12:00:00Z");

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

describe("refreshStatus", () => {
  it("polls, saves the cache and returns the badge for the pinned services", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["claude"] });
    const fetcher = (): Promise<FetchOutcome> =>
      Promise.resolve({ ok: true, result: { status: "down" } });

    const badge = await refreshStatus(NOW, fetcher);

    expect(badge).toEqual({ text: "1", color: "#B42318", title: "Claude: Down" });
    const cache = await statusCacheItem.getValue();
    expect(cache.claude).toEqual({ status: "down", fetchedAt: NOW, failures: 0 });
  });
});

describe("currentBadge", () => {
  it("counts an AI whose page showed an error as slow, and a limit not at all", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["claude", "chatgpt"] });
    const ok = { status: "ok" as const, fetchedAt: NOW, failures: 0 };
    await statusCacheItem.setValue({ claude: ok, chatgpt: ok });
    await pageSignalsItem.setValue({
      claude: { error: { seenAt: NOW } },
      chatgpt: { limit: { seenAt: NOW } },
    });
    expect(await currentBadge(NOW)).toEqual({
      text: "1",
      color: "#A15C07",
      title: "Claude: Slow (chat page) · ChatGPT: Working",
    });
  });
});
