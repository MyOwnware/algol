import { describe, expect, it } from "vitest";
import { parseResetTime } from "@/signals/reset";

// Saturday 5 December 2026, 14:00 in the test's own time zone, like the sites' times.
const NOW = new Date(2026, 11, 5, 14, 0).getTime();
const MINUTE = 60_000;
const at = (month: number, day: number, hours: number, minutes = 0, year = 2026) =>
  new Date(year, month, day, hours, minutes).getTime();

describe("parseResetTime", () => {
  it.each([
    ["resets 3pm", at(11, 5, 15)],
    ["resets 3 PM", at(11, 5, 15)],
    ["resets 3:30 p.m.", at(11, 5, 15, 30)],
    ["until 15:00", at(11, 5, 15)],
    ["at 12pm tomorrow", at(11, 6, 12)],
    ["after 12am", at(11, 6, 0)],
    ["resets 5am", at(11, 6, 5)],
    ["resets 1:59 PM", at(11, 6, 13, 59)],
    ["tomorrow at 9:00 AM", at(11, 6, 9)],
    ["It resets Monday at 9:00 AM.", at(11, 7, 9)],
    ["resets Tue at 08:30", at(11, 8, 8, 30)],
    ["resets Saturday at 3pm", at(11, 5, 15)],
    ["resets Saturday at 1pm", at(11, 12, 13)],
    ["until Dec 6, 5:17 PM", at(11, 6, 17, 17)],
    ["until 6 Dec, 17:36", at(11, 6, 17, 36)],
    ["until Sept. 10, 5:17 PM", undefined],
    ["until Jan 2, 9:00 AM", undefined],
    ["in 24 hours", NOW + 24 * 60 * MINUTE],
    ["in 2h", NOW + 120 * MINUTE],
    ["in 1 hour and 30 minutes", NOW + 90 * MINUTE],
    ["in 45 minutes", NOW + 45 * MINUTE],
    ["in 9 days", undefined],
    ["in 200 hours", undefined],
  ])("reads %j", (text, expected) => {
    expect(parseResetTime(text, NOW)).toBe(expected);
  });

  it("reads a date in late December as next year's", () => {
    const lateDecember = at(11, 30, 12);
    expect(parseResetTime("until Jan 2, 9:00 AM", lateDecember)).toBe(at(0, 2, 9, 0, 2027));
  });

  it.each([
    ["no time", "You've used 90% of your weekly limit"],
    ["a model name", "limit on 2.5 Pro until later"],
    ["hours as a word", "5-hour limit reached"],
    ["an hour past 12", "resets 13pm"],
    ["an hour past 23", "until 25:00"],
    ["minutes past 59", "until 10:75"],
    ["an error code", "Something went wrong (1076)"],
    ["a cut-off date", "until Apr 15, 12…"],
    ["garbage", "lorem ipsum 99:99 xx"],
  ])("finds nothing in %s", (_, text) => {
    expect(parseResetTime(text, NOW)).toBeUndefined();
  });
});
