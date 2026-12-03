import { t } from "@/core/i18n";
import { hasFeed, serviceName, type ServiceId } from "@/core/services";
import { statusLabels, worstStatus, type ServiceStatus, type Status } from "@/core/status";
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

// Services without a feed are listed in the tooltip but never change the colour or count.
export function badgeFor(cache: StatusCache, pinned: readonly ServiceId[]): Badge {
  const rows = pinned.map((id) => ({ id, status: statusOf(id, cache) }));
  const statuses = rows.flatMap(({ status }) => (status === "none" ? [] : [status]));
  const problems = statuses.filter((status) => status === "degraded" || status === "down").length;
  return {
    text: problems === 0 ? "" : String(problems),
    color: colors[worstStatus(statuses)],
    title: statuses.length === 0 ? t({ key: "summaryNoFeeds" }) : tooltip(rows),
  };
}

function statusOf(id: ServiceId, cache: StatusCache): ServiceStatus {
  return hasFeed(id) ? (cache[id]?.status ?? "unknown") : "none";
}

function tooltip(rows: { id: ServiceId; status: ServiceStatus }[]): string {
  return rows
    .map(({ id, status }) =>
      t({ key: "badgeRow", substitutions: [serviceName(id), t(statusLabels[status])] }),
    )
    .join(" · ");
}
