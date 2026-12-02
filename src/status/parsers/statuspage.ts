import { worstStatus, type Status } from "@/core/status";
import type { FeedResult, Incident } from "../types";
import { UNKNOWN, httpsUrl, isRecord, parseTime } from "./shared";

const indicators = new Map<unknown, Status>([
  ["none", "ok"],
  ["minor", "degraded"],
  ["maintenance", "degraded"],
  ["major", "down"],
  ["critical", "down"],
]);

const componentStatuses = new Map<unknown, Status>([
  ["operational", "ok"],
  ["degraded_performance", "degraded"],
  ["partial_outage", "degraded"],
  ["under_maintenance", "degraded"],
  ["major_outage", "down"],
]);

// Atlassian Statuspage /api/v2/summary.json, also served by incident.io pages.
// With component ids, only those components count; if none of them is in the feed,
// the page-wide indicator is used instead.
export function parseStatuspage(json: unknown, componentIds: readonly string[] = []): FeedResult {
  if (!isRecord(json) || !isRecord(json.status)) return UNKNOWN;
  const components = selectedComponents(json, componentIds);
  const status =
    components.length > 0
      ? worstStatus(components.map((c) => componentStatuses.get(c.status) ?? "unknown"))
      : indicators.get(json.status.indicator);
  if (status === undefined) return UNKNOWN;
  const incident = firstIncident(json, components.length > 0 ? componentIds : []);
  return incident ? { status, incident } : { status };
}

function selectedComponents(
  json: Record<string, unknown>,
  ids: readonly string[],
): Record<string, unknown>[] {
  if (!Array.isArray(json.components)) return [];
  return json.components.filter(isRecord).filter((c) => hasSelectedId(c, ids));
}

function hasSelectedId(value: unknown, ids: readonly string[]): boolean {
  return isRecord(value) && typeof value.id === "string" && ids.includes(value.id);
}

// Atlassian incidents list the components they affect; incident.io ones do not, so with
// a component filter those incidents are never shown.
function affects(incident: Record<string, unknown>, ids: readonly string[]): boolean {
  if (ids.length === 0) return true;
  const components = incident.components;
  return Array.isArray(components) && components.some((c) => hasSelectedId(c, ids));
}

function firstIncident(
  json: Record<string, unknown>,
  ids: readonly string[],
): Incident | undefined {
  if (!Array.isArray(json.incidents)) return undefined;
  const raw = json.incidents.filter(isRecord).find((i) => affects(i, ids));
  if (raw === undefined || typeof raw.name !== "string") return undefined;
  const pageUrl = isRecord(json.page) ? json.page.url : undefined;
  const url = httpsUrl(raw.shortlink) ?? httpsUrl(pageUrl);
  const updatedAt = parseTime(raw.updated_at);
  if (url === undefined || updatedAt === undefined) return undefined;
  return { title: raw.name, url, updatedAt };
}
