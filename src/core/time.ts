import type { Text } from "./i18n";

const MINUTE = 60_000;

export function formatAgo(ms: number): Text {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return { key: "agoJustNow" };
  if (minutes < 60) return { key: "agoMinutes", substitutions: [String(minutes)] };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { key: "agoHours", substitutions: [String(hours)] };
  return { key: "agoDays", substitutions: [String(Math.floor(hours / 24))] };
}
