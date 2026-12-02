import { isWorse, type Status } from "@/core/status";
import type { FeedResult, Incident } from "../types";
import { UNKNOWN, isRecord, parseTime } from "./shared";

const DASHBOARD_URL = "https://www.google.com/appsstatus/dashboard/";

const impacts = new Map<unknown, Status>([
  ["SERVICE_INFORMATION", "ok"],
  ["SERVICE_DISRUPTION", "degraded"],
  ["SERVICE_OUTAGE", "down"],
]);

// Google Workspace Status Dashboard incidents.json: an incident without "end" is ongoing.
export function parseGoogleWorkspace(json: unknown, productId: string): FeedResult {
  if (!Array.isArray(json)) return UNKNOWN;
  const open = json.filter(isRecord).filter((i) => i.end === undefined && affects(i, productId));
  if (open.length === 0) return { status: "ok" };
  const worst = open
    .map((raw) => ({ raw, status: impacts.get(raw.status_impact) ?? "unknown" }))
    .reduce((a, b) => (isWorse(b.status, a.status) ? b : a));
  const incident = toIncident(worst.raw);
  return incident ? { status: worst.status, incident } : { status: worst.status };
}

function affects(incident: Record<string, unknown>, productId: string): boolean {
  const products = incident.affected_products;
  return Array.isArray(products) && products.some((p) => isRecord(p) && p.id === productId);
}

function toIncident(raw: Record<string, unknown>): Incident | undefined {
  const title = titleOf(raw.external_desc);
  const updatedAt = parseTime(raw.modified);
  if (title === undefined || updatedAt === undefined) return undefined;
  const uri = raw.uri;
  const url =
    typeof uri === "string" && /^incidents\/[\w-]+$/.test(uri)
      ? DASHBOARD_URL + uri
      : DASHBOARD_URL;
  return { title, url, updatedAt };
}

// The description starts with Markdown labels such as "**Summary:**"; the title is the first real line.
function titleOf(description: unknown): string | undefined {
  if (typeof description !== "string") return undefined;
  return description
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "" && !/^\*\*[^*]+\*\*$/.test(line));
}
