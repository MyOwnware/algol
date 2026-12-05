import type { ServiceId } from "@/core/services";
import type { Status } from "@/core/status";
import { sites, type Site } from "@/sites/site";
import type { StatusCache } from "@/status/cache";

function statusOf(site: Site, cache: StatusCache): Status {
  return cache[site.service]?.status ?? "unknown";
}

// The pinned AIs in the user's order that Algol can paste into, other than the source
// and those that are down.
export function switchCandidates(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
): Site[] {
  return pinned.flatMap((id) =>
    id === source
      ? []
      : sites.filter((site) => site.service === id && statusOf(site, cache) !== "down"),
  );
}

// The first candidate that works, else the first one.
export function chooseTarget(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
): Site | undefined {
  const candidates = switchCandidates(source, pinned, cache);
  return candidates.find((site) => statusOf(site, cache) === "ok") ?? candidates[0];
}

export function hasProblem(status: Status | undefined): status is "degraded" | "down" {
  return status === "degraded" || status === "down";
}

// Hiding the pill holds for the status it was hidden on; any change of status ends it.
export function stillHidden(hiddenOn: Status | undefined, status: Status | undefined) {
  return hiddenOn !== undefined && hiddenOn === status ? hiddenOn : undefined;
}

export function pillTarget(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
  hiddenOn: Status | undefined,
): Site | undefined {
  const status = cache[source]?.status;
  if (!hasProblem(status) || hiddenOn === status) return undefined;
  return chooseTarget(source, pinned, cache);
}
