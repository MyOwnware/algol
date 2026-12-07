import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  DEFAULT_SETTINGS,
  migrateSettingsV1,
  migrateSettingsV2,
  settingsItem,
} from "@/core/settings";
import { statusCacheItem } from "@/status/cache";

const ALL = ["chatgpt", "claude", "gemini", "perplexity", "grok", "deepseek", "mistral", "copilot"];

beforeEach(() => {
  fakeBrowser.reset();
});

describe("storage defaults", () => {
  it("returns the default settings when storage is empty", async () => {
    expect(await settingsItem.getValue()).toEqual({
      refreshMinutes: 5,
      pinned: ["claude", "chatgpt", "gemini"],
      order: [
        "claude",
        "chatgpt",
        "gemini",
        "perplexity",
        "grok",
        "deepseek",
        "mistral",
        "copilot",
      ],
      rescue: true,
      detection: true,
      limitAlerts: false,
      outageAlerts: false,
    });
  });

  it("returns an empty status cache when storage is empty", async () => {
    expect(await statusCacheItem.getValue()).toEqual({});
  });

  it("keeps settings in local storage only", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, refreshMinutes: 10 });
    expect(await fakeBrowser.storage.local.get("settings")).toEqual({
      settings: { ...DEFAULT_SETTINGS, refreshMinutes: 10 },
    });
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({});
  });
});

describe("settings from version 1", () => {
  it("keep the pinned AIs first and in order, then the others, with both options on", () => {
    expect(migrateSettingsV1({ refreshMinutes: 10, pinned: ["gemini", "grok"] })).toEqual({
      refreshMinutes: 10,
      pinned: ["gemini", "grok"],
      order: ["gemini", "grok", ...ALL.filter((id) => id !== "gemini" && id !== "grok")],
      rescue: true,
      detection: true,
    });
  });

  it("are migrated in storage up to the current version", async () => {
    await fakeBrowser.storage.local.set({ settings: { refreshMinutes: 2, pinned: ["chatgpt"] } });
    await settingsItem.migrate();
    expect(await settingsItem.getValue()).toEqual({
      refreshMinutes: 2,
      pinned: ["chatgpt"],
      order: ALL,
      rescue: true,
      detection: true,
      limitAlerts: false,
      outageAlerts: false,
    });
  });
});

describe("settings from version 2", () => {
  it("keep everything and leave both alerts off", () => {
    const v2 = {
      refreshMinutes: 15,
      pinned: ["gemini" as const],
      order: ALL as typeof DEFAULT_SETTINGS.order,
      rescue: false,
      detection: true,
    };
    expect(migrateSettingsV2(v2)).toEqual({ ...v2, limitAlerts: false, outageAlerts: false });
  });

  it("are migrated in storage", async () => {
    const v2 = { ...DEFAULT_SETTINGS, rescue: false } as Record<string, unknown>;
    delete v2.limitAlerts;
    delete v2.outageAlerts;
    await fakeBrowser.storage.local.set({ settings: v2, settings$: { v: 2 } });
    await settingsItem.migrate();
    expect(await settingsItem.getValue()).toEqual({ ...DEFAULT_SETTINGS, rescue: false });
  });
});
