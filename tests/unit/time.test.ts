import { describe, expect, it } from "vitest";
import { formatAgo, formatClock, formatCountdown, formatTimer } from "@/core/time";

const MINUTE = 60_000;

describe("formatAgo", () => {
  it.each([
    ["a clock that runs behind", -5 * MINUTE],
    ["no time", 0],
    ["59 seconds", MINUTE - 1],
  ])("says just now for %s", (_, ms) => {
    expect(formatAgo(ms)).toEqual({ key: "agoJustNow" });
  });

  it.each([
    [MINUTE, "agoMinutes", "1"],
    [59 * MINUTE + 59_999, "agoMinutes", "59"],
    [60 * MINUTE, "agoHours", "1"],
    [24 * 60 * MINUTE - 1, "agoHours", "23"],
    [24 * 60 * MINUTE, "agoDays", "1"],
    [10 * 24 * 60 * MINUTE, "agoDays", "10"],
  ])("formats %i ms with %s %s", (ms, key, count) => {
    expect(formatAgo(ms)).toEqual({ key, substitutions: [count] });
  });
});

describe("formatCountdown", () => {
  it.each([
    [1, "durationMinutes", ["1"]],
    [45 * MINUTE, "durationMinutes", ["45"]],
    [59 * MINUTE + 1, "durationHours", ["1", "0"]],
    [72 * MINUTE, "durationHours", ["1", "12"]],
    [24 * 60 * MINUTE, "durationDays", ["1", "0"]],
    [(51 * 60 + 5) * MINUTE, "durationDays", ["2", "3"]],
  ])("formats %i ms with %s", (ms, key, substitutions) => {
    expect(formatCountdown(ms)).toEqual({ key, substitutions });
  });
});

describe("formatTimer", () => {
  it.each([
    [-5, "0:00:00"],
    [1, "0:00:01"],
    [(72 * 60 + 4) * 1000, "1:12:04"],
    [36 * 60 * MINUTE, "36:00:00"],
  ])("formats %i ms as %s", (ms, text) => {
    expect(formatTimer(ms)).toBe(text);
  });
});

describe("formatClock", () => {
  const now = new Date(2026, 11, 5, 14, 0).getTime();
  const later = new Date(2026, 11, 5, 15, 0).getTime();
  const tomorrow = new Date(2026, 11, 6, 5, 0).getTime();
  const time = { hour: "numeric", minute: "2-digit" } as const;

  it("gives the time alone today, and the weekday too on another day", () => {
    expect(formatClock(later, now)).toBe(new Intl.DateTimeFormat(undefined, time).format(later));
    expect(formatClock(tomorrow, now)).toBe(
      new Intl.DateTimeFormat(undefined, { weekday: "short", ...time }).format(tomorrow),
    );
  });
});
