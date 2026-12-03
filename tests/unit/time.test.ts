import { describe, expect, it } from "vitest";
import { formatAgo } from "@/core/time";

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
