import type { Settings } from "@/core/settings";

export interface SettingsEffects {
  // The new interval for the status alarm.
  alarmMinutes?: number;
  // The pinned AIs or their order changed: the badge counts only pinned ones.
  badge: boolean;
  deleteDrafts: boolean;
  clearSignals: boolean;
}

// What the background does when the user changes a setting.
export function settingsEffects(before: Settings, after: Settings): SettingsEffects {
  const effects: SettingsEffects = {
    badge: before.pinned.join() !== after.pinned.join(),
    deleteDrafts: before.rescue && !after.rescue,
    clearSignals: before.detection && !after.detection,
  };
  if (before.refreshMinutes !== after.refreshMinutes) effects.alarmMinutes = after.refreshMinutes;
  return effects;
}
