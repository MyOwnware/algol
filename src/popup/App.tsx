import { useEffect, useState } from "preact/hooks";
import { sendMessage } from "@/core/messages";
import { settingsItem, type Settings } from "@/core/settings";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { popupModel } from "./model";
import { Popup } from "./Popup";

interface Stored {
  cache: StatusCache;
  settings: Settings;
}

interface AppProps {
  requestRefresh?: () => Promise<void>;
}

export function App({ requestRefresh = () => sendMessage({ type: "refresh" }) }: AppProps) {
  const [stored, setStored] = useState<Stored>();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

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
    return () => {
      unwatchCache();
      unwatchSettings();
    };
  }, []);

  if (stored === undefined) return null;
  const model = popupModel(stored.cache, stored.settings, Date.now(), navigator.onLine);
  return (
    <Popup
      model={model}
      refreshing={refreshing}
      refreshFailed={refreshFailed}
      onRefresh={() => void refresh()}
    />
  );
}

async function load(): Promise<Stored> {
  const [cache, settings] = await Promise.all([
    statusCacheItem.getValue(),
    settingsItem.getValue(),
  ]);
  return { cache, settings };
}
