import { serviceName, type ServiceId } from "@/core/services";
import { worstStatus, type Status } from "@/core/status";
import type { StatusCache } from "./cache";

export interface Badge {
  text: string;
  color: string;
  title: string;
}

const colors: Record<Status, string> = {
  ok: "#15803D",
  degraded: "#A15C07",
  down: "#B42318",
  unknown: "#71716B",
};

const labels: Record<Status, string> = {
  ok: "Working",
  degraded: "Slow / some errors",
  down: "Down",
  unknown: "Unknown",
};

export function badgeFor(cache: StatusCache, pinned: readonly ServiceId[]): Badge {
  const rows = pinned.map((id) => ({ id, status: cache[id]?.status ?? "unknown" }));
  const problems = rows.filter(({ status }) => status === "degraded" || status === "down").length;
  return {
    text: problems === 0 ? "" : String(problems),
    color: colors[worstStatus(rows.map(({ status }) => status))],
    title: rows.map(({ id, status }) => `${serviceName(id)}: ${labels[status]}`).join(" · "),
  };
}
