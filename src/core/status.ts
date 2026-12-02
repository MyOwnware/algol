export type Status = "ok" | "degraded" | "down" | "unknown";

const severity: Record<Status, number> = { ok: 0, unknown: 1, degraded: 2, down: 3 };

export function isWorse(a: Status, b: Status): boolean {
  return severity[a] > severity[b];
}

export function worstStatus(statuses: readonly Status[]): Status {
  if (statuses.length === 0) return "unknown";
  return statuses.reduce((worst, status) => (isWorse(status, worst) ? status : worst));
}
