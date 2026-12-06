import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "@/core/settings";
import { settingsEffects } from "@/settings/effects";

const BEFORE: Settings = { ...DEFAULT_SETTINGS };
const NONE = { badge: false, deleteDrafts: false, clearSignals: false };

describe("settingsEffects", () => {
  it("does nothing when nothing changed", () => {
    expect(settingsEffects(BEFORE, { ...BEFORE })).toEqual(NONE);
  });

  it("recreates the alarm with the new interval", () => {
    expect(settingsEffects(BEFORE, { ...BEFORE, refreshMinutes: 15 })).toEqual({
      ...NONE,
      alarmMinutes: 15,
    });
  });

  it("recomputes the badge when the pinned AIs or their order change", () => {
    const reordered = { ...BEFORE, pinned: ["gemini", "claude", "chatgpt"] } as Settings;
    expect(settingsEffects(BEFORE, reordered).badge).toBe(true);
    expect(settingsEffects(BEFORE, { ...BEFORE, pinned: ["claude"] }).badge).toBe(true);
  });

  it("deletes the drafts when prompt rescue is turned off, not when it is turned on", () => {
    const off = { ...BEFORE, rescue: false };
    expect(settingsEffects(BEFORE, off).deleteDrafts).toBe(true);
    expect(settingsEffects(off, BEFORE).deleteDrafts).toBe(false);
  });

  it("clears the page signals when detection is turned off, not when it is turned on", () => {
    const off = { ...BEFORE, detection: false };
    expect(settingsEffects(BEFORE, off).clearSignals).toBe(true);
    expect(settingsEffects(off, BEFORE).clearSignals).toBe(false);
  });
});
