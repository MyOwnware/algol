import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { settingsItem } from "@/core/settings";
import { statusCacheItem } from "@/status/cache";
import type { FetchOutcome } from "@/status/fetch";
import { refreshStatus } from "@/status/refresh";
import { getMessage } from "../helpers/messages";

const NOW = Date.parse("2026-12-02T12:00:00Z");

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

describe("refreshStatus", () => {
  it("polls, saves the cache and returns the badge for the pinned services", async () => {
    await settingsItem.setValue({ refreshMinutes: 5, pinned: ["claude"] });
    const fetcher = (): Promise<FetchOutcome> =>
      Promise.resolve({ ok: true, result: { status: "down" } });

    const badge = await refreshStatus(NOW, fetcher);

    expect(badge).toEqual({ text: "1", color: "#B42318", title: "Claude: Down" });
    const cache = await statusCacheItem.getValue();
    expect(cache.claude).toEqual({ status: "down", fetchedAt: NOW, failures: 0 });
  });
});
