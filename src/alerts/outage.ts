import type { ServiceId } from "@/core/services";
import type { Settings } from "@/core/settings";
import type { Status } from "@/core/status";
import type { StatusCache } from "@/status/cache";

export const ALERT_INTERVAL = 30 * 60_000;

export type OutageKind = "down" | "back";

export interface Told {
  kind: OutageKind;
  at: number;
}

export type ToldRecord = Partial<Record<ServiceId, Told>>;

export interface OutageAlert {
  service: ServiceId;
  kind: OutageKind;
}

export interface OutageDecision {
  alerts: OutageAlert[];
  told: ToldRecord;
}

// Only the official feeds count: page errors come and go too often to notify about.
// "back" follows a "down" the user was told about, even when the 30 minutes delayed it.
export function outageAlerts(
  before: StatusCache,
  after: StatusCache,
  settings: Pick<Settings, "pinned" | "outageAlerts">,
  told: ToldRecord,
  now: number,
): OutageDecision {
  if (!settings.outageAlerts) return { alerts: [], told: {} };
  const alerts: OutageAlert[] = [];
  const next = { ...told };
  for (const service of settings.pinned) {
    const kind = alertFor(before[service]?.status, after[service]?.status, told[service]);
    const last = told[service];
    if (kind === undefined || (last !== undefined && now - last.at < ALERT_INTERVAL)) continue;
    alerts.push({ service, kind });
    next[service] = { kind, at: now };
  }
  return { alerts, told: next };
}

function alertFor(
  before: Status | undefined,
  after: Status | undefined,
  told: Told | undefined,
): OutageKind | undefined {
  // A service already down before the user was ever told is not news.
  if (after === "down" && told?.kind !== "down" && (before !== "down" || told !== undefined)) {
    return "down";
  }
  if (after === "ok" && told?.kind === "down") return "back";
  return undefined;
}
