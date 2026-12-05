import type { ServiceId } from "@/core/services";
import type { Status } from "@/core/status";
import { sites, type Site } from "@/sites/site";
import type { StatusCache } from "@/status/cache";

// What the pill is about: the official status, or the user's own usage limit.
export type Problem = "degraded" | "down" | "limit";

function statusOf(site: Site, cache: StatusCache): Status {
  return cache[site.service]?.status ?? "unknown";
}

// The pinned AIs in the user's order that Algol can paste into, other than the source,
// those that are down and those whose usage limit the user has reached.
export function switchCandidates(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
  limited: readonly ServiceId[],
): Site[] {
  return pinned.flatMap((id) =>
    id === source || limited.includes(id)
      ? []
      : sites.filter((site) => site.service === id && statusOf(site, cache) !== "down"),
  );
}

// The first candidate that works, else the first one.
export function chooseTarget(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
  limited: readonly ServiceId[],
): Site | undefined {
  const candidates = switchCandidates(source, pinned, cache, limited);
  return candidates.find((site) => statusOf(site, cache) === "ok") ?? candidates[0];
}

export function hasProblem(status: Status | undefined): status is "degraded" | "down" {
  return status === "degraded" || status === "down";
}

// A reached limit says more than a slow status: it is why the user cannot send.
export function problemOf(
  source: ServiceId,
  cache: StatusCache,
  limited: readonly ServiceId[],
): Problem | undefined {
  if (limited.includes(source)) return "limit";
  const status = cache[source]?.status;
  return hasProblem(status) ? status : undefined;
}

// Hiding the pill holds for the problem it was hidden on; any change ends it.
export function stillHidden(hiddenOn: Problem | undefined, problem: Problem | undefined) {
  return hiddenOn !== undefined && hiddenOn === problem ? hiddenOn : undefined;
}

export function pillTarget(
  source: ServiceId,
  pinned: readonly ServiceId[],
  cache: StatusCache,
  limited: readonly ServiceId[],
  hiddenOn: Problem | undefined,
): Site | undefined {
  const problem = problemOf(source, cache, limited);
  if (problem === undefined || hiddenOn === problem) return undefined;
  return chooseTarget(source, pinned, cache, limited);
}
