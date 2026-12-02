import type { Status } from "@/core/status";
import type { FeedResult, Incident } from "../types";
import { UNKNOWN, httpsUrl, isRecord, parseTime } from "./shared";

const indicators = new Map<unknown, Status>([
  ["none", "ok"],
  ["minor", "degraded"],
  ["maintenance", "degraded"],
  ["major", "down"],
  ["critical", "down"],
]);

// Atlassian Statuspage /api/v2/summary.json, also served by incident.io pages.
export function parseStatuspage(json: unknown): FeedResult {
  if (!isRecord(json) || !isRecord(json.status)) return UNKNOWN;
  const status = indicators.get(json.status.indicator);
  if (status === undefined) return UNKNOWN;
  const incident = firstIncident(json);
  return incident ? { status, incident } : { status };
}

function firstIncident(json: Record<string, unknown>): Incident | undefined {
  if (!Array.isArray(json.incidents)) return undefined;
  const first: unknown = json.incidents[0];
  if (!isRecord(first) || typeof first.name !== "string") return undefined;
  const pageUrl = isRecord(json.page) ? json.page.url : undefined;
  const url = httpsUrl(first.shortlink) ?? httpsUrl(pageUrl);
  const updatedAt = parseTime(first.updated_at);
  if (url === undefined || updatedAt === undefined) return undefined;
  return { title: first.name, url, updatedAt };
}
