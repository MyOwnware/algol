import { services, type Feed, type ServiceId } from "@/core/services";
import type { StatusCache, StatusEntry } from "./cache";
import { fetchFeed, type FetchOutcome } from "./fetch";

const MINUTE = 60_000;
const MAX_BACKOFF = 30 * MINUTE;

export type FeedFetcher = (feed: Feed) => Promise<FetchOutcome>;

// After n failures in a row, wait 1, 2, 4… minutes (at most 30) before trying again.
export function backoffMs(failures: number): number {
  return failures === 0 ? 0 : Math.min(MINUTE * 2 ** (failures - 1), MAX_BACKOFF);
}

export function isDue(entry: StatusEntry, now: number): boolean {
  return now - entry.fetchedAt >= backoffMs(entry.failures);
}

export function nextEntry(
  previous: StatusEntry | undefined,
  outcome: FetchOutcome,
  now: number,
): StatusEntry {
  if (outcome.ok) return { ...outcome.result, fetchedAt: now, failures: 0 };
  return { status: "unknown", fetchedAt: now, failures: (previous?.failures ?? 0) + 1 };
}

export async function pollAll(
  previous: StatusCache,
  now: number,
  fetcher: FeedFetcher = fetchFeed,
): Promise<StatusCache> {
  const entries = await Promise.all(
    services.map(async ({ id, feed }): Promise<[ServiceId, StatusEntry] | undefined> => {
      if (feed === undefined) return undefined;
      const entry = previous[id];
      if (entry !== undefined && !isDue(entry, now)) return [id, entry];
      return [id, nextEntry(entry, await fetcher(feed), now)];
    }),
  );
  return Object.fromEntries(entries.filter((e) => e !== undefined));
}
