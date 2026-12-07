import { useEffect, useState } from "preact/hooks";
import { browser } from "wxt/browser";
import { sendMessage } from "@/core/messages";
import { settingsItem, type Settings } from "@/core/settings";
import { shortcutKeys } from "@/popup/prompt";
import { Options, type AlertSetting } from "./Options";

const NOTIFICATIONS = { permissions: ["notifications" as const] };

// Chrome lets an extension open its own shortcuts page; Firefox has no such address.
const SHORTCUTS_URL = "chrome://extensions/shortcuts";

export function App() {
  const [settings, setSettings] = useState<Settings>();
  const [shortcut, setShortcut] = useState<string[]>();
  const [alertsAllowed, setAlertsAllowed] = useState(false);

  useEffect(() => {
    void settingsItem.getValue().then(setSettings);
    void browser.commands.getAll().then((commands) => {
      setShortcut(shortcutKeys(commands));
    });
    const checkAllowed = () => {
      void browser.permissions.contains(NOTIFICATIONS).then(setAlertsAllowed);
    };
    checkAllowed();
    // The user can also take the permission back from the browser's extension settings.
    browser.permissions.onAdded.addListener(checkAllowed);
    browser.permissions.onRemoved.addListener(checkAllowed);
    const unwatch = settingsItem.watch(setSettings);
    return () => {
      unwatch();
      browser.permissions.onAdded.removeListener(checkAllowed);
      browser.permissions.onRemoved.removeListener(checkAllowed);
    };
  }, []);

  if (settings === undefined) return null;
  return (
    <Options
      settings={settings}
      alertsAllowed={alertsAllowed}
      onAlert={(key, on) => setAlert(settings, key, on)}
      shortcut={shortcut}
      firefox={import.meta.env.BROWSER === "firefox"}
      version={browser.runtime.getManifest().version}
      onChange={(next) => void settingsItem.setValue(next)}
      onOpenShortcuts={() => void browser.tabs.create({ url: SHORTCUTS_URL })}
      onReset={() => sendMessage({ type: "resetAll" })}
    />
  );
}

// Firefox grants a permission only from a click: request() must run before anything awaits.
// With both alerts off, Algol gives the permission back, so turning one on asks again.
async function setAlert(settings: Settings, key: AlertSetting, on: boolean): Promise<boolean> {
  const granted = on ? await browser.permissions.request(NOTIFICATIONS) : true;
  if (!granted) return false;
  const next = { ...settings, [key]: on };
  await settingsItem.setValue(next);
  if (!next.limitAlerts && !next.outageAlerts) await browser.permissions.remove(NOTIFICATIONS);
  return true;
}
