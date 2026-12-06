import { useEffect, useState } from "preact/hooks";
import { browser } from "wxt/browser";
import { sendMessage } from "@/core/messages";
import { settingsItem, type Settings } from "@/core/settings";
import { shortcutKeys } from "@/popup/prompt";
import { Options } from "./Options";

// Chrome lets an extension open its own shortcuts page; Firefox has no such address.
const SHORTCUTS_URL = "chrome://extensions/shortcuts";

export function App() {
  const [settings, setSettings] = useState<Settings>();
  const [shortcut, setShortcut] = useState<string[]>();

  useEffect(() => {
    void settingsItem.getValue().then(setSettings);
    void browser.commands.getAll().then((commands) => {
      setShortcut(shortcutKeys(commands));
    });
    return settingsItem.watch(setSettings);
  }, []);

  if (settings === undefined) return null;
  return (
    <Options
      settings={settings}
      shortcut={shortcut}
      firefox={import.meta.env.BROWSER === "firefox"}
      version={browser.runtime.getManifest().version}
      onChange={(next) => void settingsItem.setValue(next)}
      onOpenShortcuts={() => void browser.tabs.create({ url: SHORTCUTS_URL })}
      onReset={() => sendMessage({ type: "resetAll" })}
    />
  );
}
