import { settingsItem } from "@/core/settings";
import { pageSignalsItem } from "@/signals/store";
import { pageOnlyErrors, withPageErrors } from "@/signals/view";
import { badgeFor, type Badge } from "./badge";
import { statusCacheItem } from "./cache";
import { pollAll, type FeedFetcher } from "./poll";

export async function refreshStatus(now: number, fetcher?: FeedFetcher): Promise<Badge> {
  const cache = await pollAll(await statusCacheItem.getValue(), now, fetcher);
  await statusCacheItem.setValue(cache);
  return currentBadge(now);
}

// An error seen on a chat page counts like a slow status; a usage limit does not change it.
export async function currentBadge(now: number): Promise<Badge> {
  const [settings, cache, signals] = await Promise.all([
    settingsItem.getValue(),
    statusCacheItem.getValue(),
    pageSignalsItem.getValue(),
  ]);
  return badgeFor(
    withPageErrors(cache, signals, now),
    settings.pinned,
    pageOnlyErrors(cache, signals, now),
  );
}
