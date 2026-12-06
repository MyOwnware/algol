import type { Text } from "@/core/i18n";
import { services, type Service, type ServiceId } from "@/core/services";
import type { Settings } from "@/core/settings";
import { statusLabels, worstStatus, type ServiceStatus, type Status } from "@/core/status";
import { formatAgo, formatClock, formatCountdown, formatTimer } from "@/core/time";
import type { PageSignals, StoredSignal } from "@/signals/store";
import { pageOnlyErrors, signalOf, withPageErrors } from "@/signals/view";
import type { StatusCache, StatusEntry } from "@/status/cache";

export interface Row {
  id: Service["id"];
  name: string;
  avatar: string;
  chatUrl: string;
  status: ServiceStatus;
  label: Text;
  // The user's usage limit, with the time left when the page named a reset time.
  limit?: { left?: Text };
  warning?: Text;
}

export type Summary =
  | { kind: "ok"; title: Text }
  | { kind: "noFeeds"; title: Text }
  | { kind: "limit"; title: Text; timer?: string; until?: Text }
  | {
      kind: "problem";
      status: Exclude<Status, "ok">;
      title: Text;
      incident?: string;
      // No link when only the chat page showed the problem: the company reported nothing.
      link?: string;
      // The official status is a problem, and the chat page showed errors too.
      alsoOnPage?: true;
    };

export interface PopupModel {
  summary: Summary;
  checked?: Text;
  offline: boolean;
  stale: boolean;
  pinned: Row[];
  others: Row[];
}

const summaryKeys = {
  degraded: "summarySlow",
  down: "summaryDown",
  unknown: "summaryUnknown",
} as const;

// Errors seen on a chat page count as a slow status; limits and warnings come from the
// page alone.
export function popupModel(
  feeds: StatusCache,
  settings: Settings,
  now: number,
  online: boolean,
  signals: PageSignals = {},
): PopupModel {
  const cache = withPageErrors(feeds, signals, now);
  const pinned = settings.pinned.flatMap((id) => services.filter((service) => service.id === id));
  const others = services.filter((service) => !settings.pinned.includes(service.id));
  const checkedAt = lastCheck(feeds);
  // A failed check leaves no result, so only answered feeds give the time shown.
  const answeredAt = lastCheck(feeds, (entry) => entry.failures === 0);
  const pageOnly = pageOnlyErrors(feeds, signals, now);
  const row = (service: Service) => rowFor(service, cache, signals, now, pageOnly);
  return {
    summary: summaryFor(pinned, cache, signals, now, pageOnly),
    checked: answeredAt === undefined ? undefined : formatAgo(now - answeredAt),
    offline: !online,
    stale: checkedAt === undefined || now - checkedAt >= settings.refreshMinutes * 60_000,
    pinned: pinned.map(row),
    others: others.map(row),
  };
}

function rowFor(
  service: Service,
  cache: StatusCache,
  signals: PageSignals,
  now: number,
  pageOnly: readonly ServiceId[],
): Row {
  const status: ServiceStatus = service.feed ? (cache[service.id]?.status ?? "unknown") : "none";
  const row: Row = {
    id: service.id,
    name: service.name,
    avatar: service.name.slice(0, 2),
    chatUrl: service.chatUrl,
    status,
    label: pageOnly.includes(service.id) ? { key: "statusDegradedPage" } : statusLabels[status],
  };
  const limit = signalOf(signals, service.id, "limit", now);
  const warning = signalOf(signals, service.id, "warning", now);
  if (limit)
    row.limit = limit.resetAt === undefined ? {} : { left: formatCountdown(limit.resetAt - now) };
  else if (warning) row.warning = warningText(warning, now);
  return row;
}

function warningText({ resetAt, remaining }: StoredSignal, now: number): Text {
  const until = resetAt === undefined ? undefined : formatClock(resetAt, now);
  if (remaining !== undefined) {
    const count = String(remaining);
    return until === undefined
      ? { key: "warningLeft", substitutions: [count] }
      : { key: "warningLeftUntil", substitutions: [count, until] };
  }
  return until === undefined
    ? { key: "warningApproaching" }
    : { key: "warningApproachingUntil", substitutions: [until] };
}

// Like the badge: services without a feed are ignored, and a feed without a result is
// unknown. An outage comes first, then the user's own limit on a pinned AI. It says where
// a problem was seen: on the official status page, on the chat page, or both.
function summaryFor(
  pinned: Service[],
  cache: StatusCache,
  signals: PageSignals,
  now: number,
  pageOnly: readonly ServiceId[],
): Summary {
  const withFeed = pinned.filter((service) => service.feed !== undefined);
  const statuses = withFeed.map((service) => cache[service.id]?.status ?? "unknown");
  const worst = worstStatus(statuses);
  const limited = pinned.find((s) => signalOf(signals, s.id, "limit", now) !== undefined);
  if (limited && worst !== "down") return limitSummary(limited, signals, now);
  const service = withFeed[statuses.indexOf(worst)];
  if (service === undefined) return { kind: "noFeeds", title: { key: "summaryNoFeeds" } };
  if (worst === "ok") return { kind: "ok", title: { key: "summaryAllOk" } };
  const pageError = signalOf(signals, service.id, "error", now);
  if (pageError && pageOnly.includes(service.id)) {
    const seen = formatAgo(now - pageError.seenAt);
    return {
      kind: "problem",
      status: worst,
      title: { key: "summaryPageError", substitutions: [service.name, seen] },
    };
  }
  const incident = cache[service.id]?.incident;
  return {
    kind: "problem",
    status: worst,
    title: { key: summaryKeys[worst], substitutions: [service.name] },
    incident: incident?.title,
    link: incident?.url ?? service.statusPageUrl,
    ...(pageError && { alsoOnPage: true }),
  };
}

function limitSummary(service: Service, signals: PageSignals, now: number): Summary {
  const title: Text = { key: "summaryLimit", substitutions: [service.name] };
  const resetAt = signalOf(signals, service.id, "limit", now)?.resetAt;
  if (resetAt === undefined) return { kind: "limit", title };
  const until: Text = { key: "limitUntil", substitutions: [formatClock(resetAt, now)] };
  return { kind: "limit", title, timer: formatTimer(resetAt - now), until };
}

function lastCheck(
  cache: StatusCache,
  counts: (entry: StatusEntry) => boolean = () => true,
): number | undefined {
  const times = Object.values(cache)
    .filter(counts)
    .map((entry) => entry.fetchedAt);
  return times.length === 0 ? undefined : Math.max(...times);
}
