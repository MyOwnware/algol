import { storage } from "wxt/utils/storage";
import { services, type ServiceId } from "./services";

export const REFRESH_CHOICES = [2, 5, 10, 15] as const;

export interface Settings {
  refreshMinutes: number;
  // The pinned AIs in failover order: always `order` without the unpinned ones.
  pinned: ServiceId[];
  // Every AI, in the order the user put them.
  order: ServiceId[];
  rescue: boolean;
  detection: boolean;
  // Notifications also need the optional "notifications" permission.
  limitAlerts: boolean;
  outageAlerts: boolean;
}

type SettingsV2 = Omit<Settings, "limitAlerts" | "outageAlerts">;

interface SettingsV1 {
  refreshMinutes: number;
  pinned: ServiceId[];
}

const PINNED: ServiceId[] = ["claude", "chatgpt", "gemini"];

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  refreshMinutes: 5,
  pinned: PINNED,
  order: orderStartingWith(PINNED),
  rescue: true,
  detection: true,
  limitAlerts: false,
  outageAlerts: false,
};

function orderStartingWith(first: readonly ServiceId[]): ServiceId[] {
  return [...first, ...services.map((s) => s.id).filter((id) => !first.includes(id))];
}

// The pinned AIs keep their order and come first; both new options start on.
export function migrateSettingsV1({ refreshMinutes, pinned }: SettingsV1): SettingsV2 {
  return {
    refreshMinutes,
    pinned,
    order: orderStartingWith(pinned),
    rescue: true,
    detection: true,
  };
}

// Notifications stay off until the user turns them on and allows them.
export function migrateSettingsV2(settings: SettingsV2): Settings {
  return { ...settings, limitAlerts: false, outageAlerts: false };
}

export const settingsItem = storage.defineItem<Settings>("local:settings", {
  fallback: DEFAULT_SETTINGS,
  version: 3,
  migrations: { 2: migrateSettingsV1, 3: migrateSettingsV2 },
});
