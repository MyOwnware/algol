import type { ServiceId } from "@/core/services";
import { worstStatus } from "@/core/status";
import type { StatusCache } from "@/status/cache";
import type { SignalKind } from "./notice";
import { activeSignals, type PageSignals, type ServiceSignals, type StoredSignal } from "./store";

// The official status, made at least "degraded" for an AI whose page showed an error,
// even when its feed never answered: a blocked network or a status page that is down
// itself is when the page matters most. Check times come from the feeds alone, never
// from this result.
export function withPageErrors(cache: StatusCache, signals: PageSignals, now: number): StatusCache {
  const active = activeSignals(signals, now);
  const result: StatusCache = { ...cache };
  for (const [service, kinds] of Object.entries(active) as [ServiceId, ServiceSignals][]) {
    if (kinds.error === undefined) continue;
    const entry = cache[service] ?? {
      status: "unknown",
      fetchedAt: kinds.error.seenAt,
      failures: 0,
    };
    result[service] = { ...entry, status: worstStatus([entry.status, "degraded"]) };
  }
  return result;
}

// When the newest error still showing on a chat page was seen.
export function lastPageError(signals: PageSignals, now: number): number | undefined {
  const times = Object.values(activeSignals(signals, now)).flatMap((kinds) =>
    kinds.error ? [kinds.error.seenAt] : [],
  );
  return times.length === 0 ? undefined : Math.max(...times);
}

export function signalOf(
  signals: PageSignals,
  service: ServiceId,
  kind: SignalKind,
  now: number,
): StoredSignal | undefined {
  return activeSignals(signals, now)[service]?.[kind];
}

export function limitedServices(signals: PageSignals, now: number): ServiceId[] {
  const active = activeSignals(signals, now);
  return (Object.keys(active) as ServiceId[]).filter((id) => active[id]?.limit !== undefined);
}
