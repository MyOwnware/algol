import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { statusCacheItem } from "@/status/cache";

beforeEach(() => {
  fakeBrowser.reset();
});

describe("storage defaults", () => {
  it("returns the default settings when storage is empty", async () => {
    expect(await settingsItem.getValue()).toEqual({
      refreshMinutes: 5,
      pinned: ["claude", "chatgpt", "gemini"],
    });
    expect(DEFAULT_SETTINGS.pinned).toEqual(["claude", "chatgpt", "gemini"]);
  });

  it("returns an empty status cache when storage is empty", async () => {
    expect(await statusCacheItem.getValue()).toEqual({});
  });

  it("keeps settings in local storage only", async () => {
    await settingsItem.setValue({ refreshMinutes: 10, pinned: ["gemini"] });
    expect(await fakeBrowser.storage.local.get("settings")).toEqual({
      settings: { refreshMinutes: 10, pinned: ["gemini"] },
    });
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({});
  });
});
