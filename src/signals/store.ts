import { storage } from "wxt/utils/storage";
import type { ServiceId } from "@/core/services";
import type { PageSignal, SignalKind } from "./notice";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const ERROR_LIFETIME = 10 * MINUTE;
export const LIMIT_LIFETIME = 12 * HOUR;
// "Approaching limit" says nothing about when it ends; it fades after an hour.
export const WARNING_LIFETIME = HOUR;

export interface StoredSignal {
  seenAt: number;
  resetAt?: number;
  remaining?: number;
}

export type ServiceSignals = Partial<Record<SignalKind, StoredSignal>>;
export type PageSignals = Partial<Record<ServiceId, ServiceSignals>>;

export const pageSignalsItem = storage.defineItem<PageSignals>("local:pageSignals", {
  fallback: {},
  version: 1,
});

const lifetimes: Record<SignalKind, number> = {
  error: ERROR_LIFETIME,
  limit: LIMIT_LIFETIME,
  warning: WARNING_LIFETIME,
};

// An error is shown for a while; a limit and a warning until the time they name.
export function expiresAt(kind: SignalKind, { seenAt, resetAt }: StoredSignal): number {
  return kind === "error" ? seenAt + ERROR_LIFETIME : (resetAt ?? seenAt + lifetimes[kind]);
}

function mapSignals(
  signals: PageSignals,
  keep: (kind: SignalKind, signal: StoredSignal, service: ServiceId) => boolean,
): PageSignals {
  const result: PageSignals = {};
  for (const [service, kinds] of Object.entries(signals) as [ServiceId, ServiceSignals][]) {
    const kept = Object.entries(kinds).filter(([kind, signal]) =>
      keep(kind as SignalKind, signal, service),
    );
    if (kept.length > 0) result[service] = Object.fromEntries(kept);
  }
  return result;
}

export function activeSignals(signals: PageSignals, now: number): PageSignals {
  return mapSignals(signals, (kind, signal) => expiresAt(kind, signal) > now);
}

// A limit makes an earlier warning about it old news.
export function withSignal(
  signals: PageSignals,
  service: ServiceId,
  { kind, resetAt, remaining }: PageSignal,
  now: number,
): PageSignals {
  const stored: StoredSignal = { seenAt: now };
  if (resetAt !== undefined) stored.resetAt = resetAt;
  if (remaining !== undefined) stored.remaining = remaining;
  const current = { ...signals[service], [kind]: stored };
  if (kind === "limit") delete current.warning;
  return activeSignals({ ...signals, [service]: current }, now);
}

// An answer to the user's prompt shows the site works again; a warning still holds.
export function afterAnswer(signals: PageSignals, service: ServiceId, now: number): PageSignals {
  return activeSignals(
    mapSignals(signals, (kind, _, owner) => owner !== service || kind === "warning"),
    now,
  );
}

export function nextExpiry(signals: PageSignals): number | undefined {
  const times = Object.values(signals).flatMap((kinds) =>
    Object.entries(kinds).map(([kind, signal]) => expiresAt(kind as SignalKind, signal)),
  );
  return times.length === 0 ? undefined : Math.min(...times);
}
