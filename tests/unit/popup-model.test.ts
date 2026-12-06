import { describe, expect, it } from "vitest";
import type { ServiceId } from "@/core/services";
import { DEFAULT_SETTINGS, type Settings } from "@/core/settings";
import type { Status } from "@/core/status";
import type { StatusCache, StatusEntry } from "@/status/cache";
import { popupModel } from "@/popup/model";

const MINUTE = 60_000;
const NOW = Date.parse("2026-12-03T12:00:00Z");
const settings: Settings = { ...DEFAULT_SETTINGS };

function cacheOf(
  statuses: Partial<Record<ServiceId, Status>>,
  changes: Partial<StatusEntry> = {},
): StatusCache {
  return Object.fromEntries(
    Object.entries(statuses).map(([id, status]) => [
      id,
      { status, fetchedAt: NOW - 2 * MINUTE, failures: 0, ...changes },
    ]),
  );
}

const allOk = cacheOf({ claude: "ok", chatgpt: "ok", gemini: "ok", perplexity: "ok" });

describe("popupModel summary", () => {
  it("says all pinned AIs work", () => {
    expect(popupModel(allOk, settings, NOW, true).summary).toEqual({
      kind: "ok",
      title: { key: "summaryAllOk" },
    });
  });

  it("names a pinned service that is down and links to its status page", () => {
    const cache = { ...allOk, ...cacheOf({ claude: "down" }) };
    expect(popupModel(cache, settings, NOW, true).summary).toEqual({
      kind: "problem",
      status: "down",
      title: { key: "summaryDown", substitutions: ["Claude"] },
      incident: undefined,
      link: "https://status.claude.com/",
    });
  });

  it("shows the incident title and links to the incident when the feed has one", () => {
    const incident = { title: "Elevated errors", url: "https://stspg.io/x", updatedAt: NOW };
    const cache = { ...allOk, ...cacheOf({ claude: "degraded" }, { incident }) };
    expect(popupModel(cache, settings, NOW, true).summary).toMatchObject({
      title: { key: "summarySlow", substitutions: ["Claude"] },
      incident: "Elevated errors",
      link: "https://stspg.io/x",
    });
  });

  it("picks the most severe problem over a slow service", () => {
    const cache = { ...allOk, ...cacheOf({ claude: "degraded", gemini: "down" }) };
    expect(popupModel(cache, settings, NOW, true).summary).toMatchObject({
      status: "down",
      title: { key: "summaryDown", substitutions: ["Gemini"] },
    });
  });

  it("picks the first pinned service when two are equally affected", () => {
    const cache = { ...allOk, ...cacheOf({ gemini: "down", chatgpt: "down" }) };
    expect(popupModel(cache, settings, NOW, true).summary).toMatchObject({
      title: { key: "summaryDown", substitutions: ["ChatGPT"] },
    });
  });

  it("reports an unknown status, including a pinned service without a check yet", () => {
    const cache = cacheOf({ claude: "ok", gemini: "ok" });
    expect(popupModel(cache, settings, NOW, true).summary).toMatchObject({
      status: "unknown",
      title: { key: "summaryUnknown", substitutions: ["ChatGPT"] },
      link: "https://status.openai.com/",
    });
  });

  it("leaves pinned services without a feed out of the summary", () => {
    const model = popupModel(allOk, { ...settings, pinned: ["grok", "claude"] }, NOW, true);
    expect(model.summary.kind).toBe("ok");
  });

  it("says so when no pinned service has a feed", () => {
    const pinned: ServiceId[] = ["grok", "deepseek"];
    expect(popupModel(allOk, { ...settings, pinned }, NOW, true).summary).toEqual({
      kind: "noFeeds",
      title: { key: "summaryNoFeeds" },
    });
  });

  it("ignores problems of services that are not pinned", () => {
    const cache = { ...allOk, ...cacheOf({ perplexity: "down" }) };
    expect(popupModel(cache, settings, NOW, true).summary.kind).toBe("ok");
  });
});

describe("popupModel rows", () => {
  it("lists pinned services in the settings order, then the others", () => {
    const model = popupModel(allOk, { ...settings, pinned: ["gemini", "claude"] }, NOW, true);
    expect(model.pinned.map((row) => row.id)).toEqual(["gemini", "claude"]);
    expect(model.others.map((row) => row.id)).toEqual([
      "chatgpt",
      "perplexity",
      "grok",
      "deepseek",
      "mistral",
      "copilot",
    ]);
  });

  it("ignores a pinned id that no longer exists", () => {
    const pinned: ServiceId[] = ["claude", "removed" as ServiceId];
    expect(popupModel(allOk, { ...settings, pinned }, NOW, true).pinned).toHaveLength(1);
  });

  it("describes each row with its avatar, chat link and status word", () => {
    const cache = { ...allOk, ...cacheOf({ chatgpt: "degraded" }) };
    const model = popupModel(cache, settings, NOW, true);
    expect(model.pinned[1]).toEqual({
      id: "chatgpt",
      name: "ChatGPT",
      avatar: "Ch",
      chatUrl: "https://chatgpt.com/",
      status: "degraded",
      label: { key: "statusDegraded" },
    });
  });

  it("marks services without a feed and feeds without a result", () => {
    const rows = popupModel({}, settings, NOW, true).others;
    expect(rows.find((row) => row.id === "perplexity")).toMatchObject({
      status: "unknown",
      label: { key: "statusUnknown" },
    });
    expect(rows.find((row) => row.id === "mistral")).toMatchObject({
      avatar: "Le",
      status: "none",
      label: { key: "statusNone" },
    });
  });
});

describe("popupModel freshness", () => {
  it("shows the time of the most recent check", () => {
    const cache = { ...allOk, ...cacheOf({ claude: "ok" }, { fetchedAt: NOW - 30 * MINUTE }) };
    expect(popupModel(cache, settings, NOW, true).checked).toEqual({
      key: "agoMinutes",
      substitutions: ["2"],
    });
  });

  it("has no check time and is stale before the first check", () => {
    const model = popupModel({}, settings, NOW, true);
    expect(model.checked).toBeUndefined();
    expect(model.stale).toBe(true);
  });

  it("becomes stale after the refresh interval", () => {
    const at = (minutes: number) =>
      cacheOf({ claude: "ok" }, { fetchedAt: NOW - minutes * MINUTE });
    expect(popupModel(at(4), settings, NOW, true).stale).toBe(false);
    expect(popupModel(at(5), settings, NOW, true).stale).toBe(true);
  });

  it("reports offline", () => {
    expect(popupModel(allOk, settings, NOW, false).offline).toBe(true);
    expect(popupModel(allOk, settings, NOW, true).offline).toBe(false);
  });
});

describe("popupModel with page signals", () => {
  const HOUR = 60 * MINUTE;

  const seen = { error: { seenAt: NOW - 3 * MINUTE } };
  const onPage = {
    kind: "problem",
    status: "degraded",
    title: {
      key: "summaryPageError",
      substitutions: ["ChatGPT", { key: "agoMinutes", substitutions: ["3"] }],
    },
  };

  it("says when only the chat page showed errors, with no official link", () => {
    const model = popupModel(allOk, settings, NOW, true, { chatgpt: seen });
    expect(model.summary).toEqual(onPage);
    expect(model.pinned[1]).toMatchObject({
      status: "degraded",
      label: { key: "statusDegradedPage" },
    });
  });

  it("says so too when no status page has answered", () => {
    const model = popupModel({}, settings, NOW, true, { chatgpt: seen });
    expect(model.summary).toEqual(onPage);
    expect(model.checked).toBeUndefined();
    expect(model.stale).toBe(true);
  });

  it("keeps the official wording and link, and adds the chat page, when both saw it", () => {
    const cache = { ...allOk, ...cacheOf({ chatgpt: "degraded" }) };
    const model = popupModel(cache, settings, NOW, true, { chatgpt: seen });
    expect(model.summary).toEqual({
      kind: "problem",
      status: "degraded",
      title: { key: "summarySlow", substitutions: ["ChatGPT"] },
      incident: undefined,
      link: "https://status.openai.com/",
      alsoOnPage: true,
    });
    expect(model.pinned[1]?.label).toEqual({ key: "statusDegraded" });
  });

  it("keeps the official wording alone when only the status page reports it", () => {
    const cache = { ...allOk, ...cacheOf({ chatgpt: "degraded" }) };
    expect(popupModel(cache, settings, NOW, true, {}).summary).not.toHaveProperty("alsoOnPage");
  });

  it("counts a failed feed check as no result for the time shown", () => {
    const failed = cacheOf({ claude: "unknown", chatgpt: "unknown" }, { failures: 1 });
    const model = popupModel(failed, settings, NOW, true, { claude: seen });
    expect(model.pinned[0]?.status).toBe("degraded");
    expect(model.checked).toBeUndefined();
    expect(model.stale).toBe(false);
  });

  it("shows the user's limit with a countdown on the row and in the summary", () => {
    const signals = {
      chatgpt: { limit: { seenAt: NOW, resetAt: NOW + HOUR + 12 * MINUTE + 4_000 } },
    };
    const model = popupModel(allOk, settings, NOW, true, signals);
    expect(model.pinned[1]).toMatchObject({
      status: "ok",
      limit: { left: { key: "durationHours", substitutions: ["1", "13"] } },
    });
    expect(model.summary).toMatchObject({
      kind: "limit",
      title: { key: "summaryLimit", substitutions: ["ChatGPT"] },
      timer: "1:12:04",
      until: { key: "limitUntil" },
    });
  });

  it("shows a limit without a reset time without a countdown", () => {
    const signals = { gemini: { limit: { seenAt: NOW } } };
    const model = popupModel(allOk, settings, NOW, true, signals);
    expect(model.pinned[2]?.limit).toEqual({});
    expect(model.summary).toEqual({
      kind: "limit",
      title: { key: "summaryLimit", substitutions: ["Gemini"] },
    });
  });

  it("puts an outage before a limit, and a limit before a slow AI", () => {
    const signals = { claude: { limit: { seenAt: NOW } } };
    const down = { ...allOk, ...cacheOf({ gemini: "down" }) };
    const slow = { ...allOk, ...cacheOf({ gemini: "degraded" }) };
    expect(popupModel(down, settings, NOW, true, signals).summary.kind).toBe("problem");
    expect(popupModel(slow, settings, NOW, true, signals).summary.kind).toBe("limit");
  });

  it.each([
    [{ remaining: 5, resetAt: NOW + HOUR }, "warningLeftUntil"],
    [{ remaining: 5 }, "warningLeft"],
    [{ resetAt: NOW + HOUR }, "warningApproachingUntil"],
    [{}, "warningApproaching"],
  ])("notes a warning %j on the row only", (fields, key) => {
    const signals = { claude: { warning: { seenAt: NOW, ...fields } } };
    const model = popupModel(allOk, settings, NOW, true, signals);
    expect(model.pinned[0]?.warning?.key).toBe(key);
    expect(model.pinned[0]?.status).toBe("ok");
    expect(model.summary.kind).toBe("ok");
  });
});
