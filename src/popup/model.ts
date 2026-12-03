import type { Text } from "@/core/i18n";
import { services, type Service } from "@/core/services";
import type { Settings } from "@/core/settings";
import { worstStatus, type Status } from "@/core/status";
import { formatAgo } from "@/core/time";
import type { StatusCache } from "@/status/cache";

export type RowStatus = Status | "none";

export interface Row {
  id: Service["id"];
  name: string;
  avatar: string;
  chatUrl: string;
  status: RowStatus;
  label: Text;
}

export type Summary =
  | { kind: "ok"; title: Text }
  | {
      kind: "problem";
      status: Exclude<Status, "ok">;
      title: Text;
      incident?: string;
      link: string;
    };

export interface PopupModel {
  summary: Summary;
  checked?: Text;
  offline: boolean;
  stale: boolean;
  pinned: Row[];
  others: Row[];
}

const labels: Record<RowStatus, Text> = {
  ok: { key: "statusOk" },
  degraded: { key: "statusDegraded" },
  down: { key: "statusDown" },
  unknown: { key: "statusUnknown" },
  none: { key: "statusNone" },
};

const summaryKeys = {
  degraded: "summarySlow",
  down: "summaryDown",
  unknown: "summaryUnknown",
} as const;

export function popupModel(
  cache: StatusCache,
  settings: Settings,
  now: number,
  online: boolean,
): PopupModel {
  const pinned = settings.pinned.flatMap((id) => services.filter((service) => service.id === id));
  const others = services.filter((service) => !settings.pinned.includes(service.id));
  const checkedAt = lastCheck(cache);
  return {
    summary: summaryFor(pinned, cache),
    checked: checkedAt === undefined ? undefined : formatAgo(now - checkedAt),
    offline: !online,
    stale: checkedAt === undefined || now - checkedAt >= settings.refreshMinutes * 60_000,
    pinned: pinned.map((service) => rowFor(service, cache)),
    others: others.map((service) => rowFor(service, cache)),
  };
}

function rowFor(service: Service, cache: StatusCache): Row {
  const status: RowStatus = service.feed ? (cache[service.id]?.status ?? "unknown") : "none";
  return {
    id: service.id,
    name: service.name,
    avatar: service.name.slice(0, 2),
    chatUrl: service.chatUrl,
    status,
    label: labels[status],
  };
}

// Like the badge, a pinned service without a fresh status counts as unknown.
function summaryFor(pinned: Service[], cache: StatusCache): Summary {
  const statuses = pinned.map((service) => cache[service.id]?.status ?? "unknown");
  const worst = worstStatus(statuses);
  const index = statuses.indexOf(worst);
  const service = pinned[index];
  if (worst === "ok" || service === undefined) {
    return { kind: "ok", title: { key: "summaryAllOk" } };
  }
  const incident = cache[service.id]?.incident;
  return {
    kind: "problem",
    status: worst,
    title: { key: summaryKeys[worst], substitutions: [service.name] },
    incident: incident?.title,
    link: incident?.url ?? service.statusPageUrl,
  };
}

function lastCheck(cache: StatusCache): number | undefined {
  const times = Object.values(cache).map((entry) => entry.fetchedAt);
  return times.length === 0 ? undefined : Math.max(...times);
}
