import { settingsItem } from "@/core/settings";
import { badgeFor, type Badge } from "./badge";
import { statusCacheItem } from "./cache";
import { pollAll, type FeedFetcher } from "./poll";

export async function refreshStatus(now: number, fetcher?: FeedFetcher): Promise<Badge> {
  const [settings, previous] = await Promise.all([
    settingsItem.getValue(),
    statusCacheItem.getValue(),
  ]);
  const cache = await pollAll(previous, now, fetcher);
  await statusCacheItem.setValue(cache);
  return badgeFor(cache, settings.pinned);
}
