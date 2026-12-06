import { useEffect, useState } from "preact/hooks";
import { browser } from "wxt/browser";
import { sendMessage, type PromptReply } from "@/core/messages";
import type { ServiceId } from "@/core/services";
import { settingsItem, type Settings } from "@/core/settings";
import { pageSignalsItem, type PageSignals } from "@/signals/store";
import { limitedServices, withPageErrors } from "@/signals/view";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { copyText } from "@/ui/edit";
import { popupModel } from "./model";
import { Popup } from "./Popup";
import { promptSection, shortcutKeys } from "./prompt";

interface Stored {
  cache: StatusCache;
  settings: Settings;
  signals: PageSignals;
}

interface Source {
  tab: { id: number; index: number };
  prompt: PromptReply;
}

interface AppProps {
  requestRefresh?: () => Promise<void>;
}

export function App({ requestRefresh = () => sendMessage({ type: "refresh" }) }: AppProps) {
  const [stored, setStored] = useState<Stored>();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [source, setSource] = useState<Source>();
  const [shortcut, setShortcut] = useState<string[]>();
  const [, setTick] = useState(0);

  // The cached status stays on screen; the line tells the user it may be old.
  async function refresh() {
    setRefreshing(true);
    try {
      await requestRefresh();
      setRefreshFailed(false);
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadSource().then(setSource);
    void browser.commands.getAll().then((commands) => {
      setShortcut(shortcutKeys(commands));
    });
    void load().then((loaded) => {
      setStored(loaded);
      if (popupModel(loaded.cache, loaded.settings, Date.now(), true).stale) void refresh();
    });
    const unwatchCache = statusCacheItem.watch((cache) => {
      setStored((current) => current && { ...current, cache });
    });
    const unwatchSettings = settingsItem.watch((settings) => {
      setStored((current) => current && { ...current, settings });
    });
    const unwatchSignals = pageSignalsItem.watch((signals) => {
      setStored((current) => current && { ...current, signals });
    });
    return () => {
      unwatchCache();
      unwatchSettings();
      unwatchSignals();
    };
  }, []);

  // The countdown to the end of a usage limit moves every second.
  const counting = stored !== undefined && limitedServices(stored.signals, Date.now()).length > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => {
      setTick((tick) => tick + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [counting]);

  if (stored === undefined) return null;
  const now = Date.now();
  const model = popupModel(stored.cache, stored.settings, now, navigator.onLine, stored.signals);
  const section =
    source &&
    promptSection(
      source.prompt,
      stored.settings.pinned,
      withPageErrors(stored.cache, stored.signals, now),
      limitedServices(stored.signals, now),
    );
  const prompt = source &&
    section && {
      section,
      onSend: (target: ServiceId) => {
        const { id, index } = source.tab;
        void sendMessage({ type: "switchTab", tabId: id, index, target }).then(() => {
          window.close();
        });
      },
      onCopy: () => {
        copyText(source.prompt.text);
      },
    };
  return (
    <Popup
      model={model}
      refreshing={refreshing}
      refreshFailed={refreshFailed}
      onRefresh={() => void refresh()}
      onSettings={() => void browser.runtime.openOptionsPage()}
      prompt={prompt}
      shortcut={shortcut}
    />
  );
}

// The active tab of this window, and its prompt when it is a supported chat page. The
// tab's id and position need no "tabs" permission.
async function loadSource(): Promise<Source | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return undefined;
  // Without an answer from the background there is no prompt to show; the rest of the
  // popup works on its own and says so when a refresh fails.
  const prompt = await sendMessage({ type: "readTab", tabId: tab.id }).catch(() => undefined);
  return prompt && { tab: { id: tab.id, index: tab.index }, prompt };
}

async function load(): Promise<Stored> {
  const [cache, settings, signals] = await Promise.all([
    statusCacheItem.getValue(),
    settingsItem.getValue(),
    pageSignalsItem.getValue(),
  ]);
  return { cache, settings, signals };
}
