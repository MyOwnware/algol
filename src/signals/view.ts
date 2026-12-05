import type { ServiceId } from "@/core/services";
import { worstStatus } from "@/core/status";
import type { StatusCache } from "@/status/cache";
import type { SignalKind } from "./notice";
import { activeSignals, type PageSignals, type StoredSignal } from "./store";

// The official status, made at least "degraded" for an AI whose page showed an error.
// Only services the feeds have answered for are changed, so a check time stays a real one.
export function withPageErrors(cache: StatusCache, signals: PageSignals, now: number): StatusCache {
  const active = activeSignals(signals, now);
  const result: StatusCache = { ...cache };
  for (const [service, entry] of Object.entries(cache) as [ServiceId, StatusCache[ServiceId]][]) {
    if (entry === undefined || active[service]?.error === undefined) continue;
    result[service] = { ...entry, status: worstStatus([entry.status, "degraded"]) };
  }
  return result;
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
