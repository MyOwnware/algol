import { describe, expect, it, vi } from "vitest";
import type { Feed } from "@/core/services";
import type { StatusCache, StatusEntry } from "@/status/cache";
import type { FetchOutcome } from "@/status/fetch";
import { backoffMs, isDue, nextEntry, pollAll } from "@/status/poll";

const MINUTE = 60_000;
const NOW = Date.parse("2026-12-02T12:00:00Z");
const down: FetchOutcome = { ok: true, result: { status: "down" } };

function entry(changes: Partial<StatusEntry> = {}): StatusEntry {
  return { status: "ok", fetchedAt: NOW - 5 * MINUTE, failures: 0, ...changes };
}

describe("backoffMs", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 4],
    [5, 16],
    [6, 30],
    [20, 30],
  ])("waits after %i failures for %i minutes", (failures, minutes) => {
    expect(backoffMs(failures)).toBe(minutes * MINUTE);
  });
});

describe("isDue", () => {
  it("is due right away after a success", () => {
    expect(isDue(entry({ fetchedAt: NOW }), NOW)).toBe(true);
  });

  it("waits for the backoff after failures", () => {
    const failed = entry({ failures: 4, fetchedAt: NOW });
    expect(isDue(failed, NOW + 8 * MINUTE - 1)).toBe(false);
    expect(isDue(failed, NOW + 8 * MINUTE)).toBe(true);
  });
});

describe("nextEntry", () => {
  it("stores the result and resets failures after a success", () => {
    expect(nextEntry(entry({ failures: 3 }), down, NOW)).toEqual({
      status: "down",
      fetchedAt: NOW,
      failures: 0,
    });
  });

  it("counts failures and drops the old incident", () => {
    const previous = entry({ incident: { title: "x", url: "https://x.example", updatedAt: 1 } });
    expect(nextEntry(previous, { ok: false }, NOW)).toEqual({
      status: "unknown",
      fetchedAt: NOW,
      failures: 1,
    });
    expect(nextEntry(entry({ failures: 2 }), { ok: false }, NOW).failures).toBe(3);
  });

  it("counts the first failure without a previous entry", () => {
    expect(nextEntry(undefined, { ok: false }, NOW).failures).toBe(1);
  });
});

describe("pollAll", () => {
  it("polls every service with a feed and skips the others", async () => {
    const fetcher = vi.fn((feed: Feed) =>
      Promise.resolve<FetchOutcome>(feed.url.includes("claude") ? down : { ok: false }),
    );
    const cache = await pollAll({}, NOW, fetcher);
    expect(Object.keys(cache).sort()).toEqual([
      "chatgpt",
      "claude",
      "gemini",
      "mistral",
      "perplexity",
    ]);
    expect(cache.claude).toEqual({ status: "down", fetchedAt: NOW, failures: 0 });
    expect(cache.chatgpt).toEqual({ status: "unknown", fetchedAt: NOW, failures: 1 });
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("keeps a failing service untouched until its backoff has passed", async () => {
    const waiting = entry({ status: "unknown", failures: 3, fetchedAt: NOW - MINUTE });
    const previous: StatusCache = { claude: waiting };
    const fetcher = vi.fn(() => Promise.resolve(down));
    const cache = await pollAll(previous, NOW, fetcher);
    expect(cache.claude).toBe(waiting);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("retries after the backoff and resets failures on success", async () => {
    const previous: StatusCache = { claude: entry({ failures: 3, fetchedAt: NOW - 4 * MINUTE }) };
    const cache = await pollAll(previous, NOW, () => Promise.resolve(down));
    expect(cache.claude).toEqual({ status: "down", fetchedAt: NOW, failures: 0 });
  });
});
