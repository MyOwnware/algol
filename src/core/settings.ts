import { storage } from "wxt/utils/storage";
import type { ServiceId } from "./services";

export interface Settings {
  refreshMinutes: number;
  pinned: ServiceId[];
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  refreshMinutes: 5,
  pinned: ["claude", "chatgpt", "gemini"],
};

export const settingsItem = storage.defineItem<Settings>("local:settings", {
  fallback: DEFAULT_SETTINGS,
  version: 1,
});
