import { useEffect, useState } from "preact/hooks";
import { browser } from "wxt/browser";
import { settingsItem, type Settings } from "@/core/settings";
import { shortcutKeys } from "@/popup/prompt";
import { Welcome } from "./Welcome";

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
    <Welcome
      firefox={import.meta.env.BROWSER === "firefox"}
      pinned={settings.pinned}
      shortcut={shortcut}
      onOpenSettings={() => void browser.runtime.openOptionsPage()}
    />
  );
}
