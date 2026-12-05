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

// Rounded up, so that "0m" never shows while time is left.
export function formatCountdown(ms: number): Text {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    return {
      key: "durationDays",
      substitutions: [String(Math.floor(hours / 24)), String(hours % 24)],
    };
  }
  if (hours > 0)
    return { key: "durationHours", substitutions: [String(hours), String(minutes % 60)] };
  return { key: "durationMinutes", substitutions: [String(minutes)] };
}

// Hours, minutes and seconds, like 1:12:04.
export function formatTimer(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

// The time in the browser's own format, with the weekday when it is not today.
export function formatClock(at: number, now: number): string {
  const today = new Date(at).toDateString() === new Date(now).toDateString();
  const options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  return new Intl.DateTimeFormat(
    undefined,
    today ? options : { weekday: "short", ...options },
  ).format(at);
}
