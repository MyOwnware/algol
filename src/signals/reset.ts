const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// No site's limit lasts longer than a week; a later time is a misreading.
const LONGEST_LIMIT = 8 * DAY;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?`;
const DATE = new RegExp(String.raw`\b(?:${MONTH}\s+(\d{1,2})|(\d{1,2})\s+${MONTH})\b`, "i");
const WEEKDAY = /\b(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rsday|urday|r|rs)?\b/i;
const TIME = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?|\b(\d{1,2}):(\d{2})\b/gi;
const DURATION =
  /\bin (\d+) ?(h|hrs?|hours?|m|mins?|minutes?)\b(?: and (\d+) ?(?:m|mins?|minutes?)\b)?/i;

interface Clock {
  hours: number;
  minutes: number;
}

// The reset time a limit message names, read in the browser's own time zone, as the
// site writes it. Supports "in 2 hours", "3pm", "3:00 PM", "15:00", "tomorrow at 9am",
// "Monday at 9:00 AM" and "Sep 10, 5:17 PM" or "25 Sept, 17:36".
export function parseResetTime(text: string, now: number): number | undefined {
  const at = durationFrom(text, now) ?? clockTimeFrom(text, now);
  return at !== undefined && at > now && at <= now + LONGEST_LIMIT ? at : undefined;
}

function durationFrom(text: string, now: number): number | undefined {
  const found = DURATION.exec(text);
  if (found === null) return undefined;
  const [, amount, unit = "", extraMinutes] = found;
  const first = Number(amount) * (unit.toLowerCase().startsWith("h") ? HOUR : MINUTE);
  return now + first + Number(extraMinutes ?? 0) * MINUTE;
}

function clockTimeFrom(text: string, now: number): number | undefined {
  const clock = clockFrom(text);
  if (clock === undefined) return undefined;
  const day = new Date(now);
  const date = DATE.exec(text);
  const weekday = WEEKDAY.exec(text);
  if (date !== null) return onDate(date, clock, now);
  if (/\btomorrow\b/i.test(text)) day.setDate(day.getDate() + 1);
  else if (weekday !== null) day.setDate(day.getDate() + daysUntil(weekday[1] ?? "", day));
  const at = withClock(day, clock);
  // A time of day that has passed is tomorrow's, and a weekday that is today is next week's.
  return at <= now ? at + (weekday === null ? DAY : 7 * DAY) : at;
}

function clockFrom(text: string): Clock | undefined {
  for (const [, h12, m12, half, h24, m24] of text.matchAll(TIME)) {
    const clock = half === undefined ? clock24(h24, m24) : clock12(h12, m12, half);
    if (clock !== undefined) return clock;
  }
  return undefined;
}

function clock12(hours = "", minutes = "0", half: string): Clock | undefined {
  const h = Number(hours);
  const m = Number(minutes);
  if (h < 1 || h > 12 || m > 59) return undefined;
  return { hours: (h % 12) + (half.toLowerCase() === "p" ? 12 : 0), minutes: m };
}

function clock24(hours = "", minutes = ""): Clock | undefined {
  const h = Number(hours);
  const m = Number(minutes);
  return h > 23 || m > 59 ? undefined : { hours: h, minutes: m };
}

function onDate(date: RegExpExecArray, clock: Clock, now: number): number {
  const [, monthFirst, dayAfter, dayFirst, monthAfter] = date;
  const month = MONTHS.indexOf((monthFirst ?? monthAfter ?? "").toLowerCase());
  const day = new Date(now);
  day.setMonth(month, Number(dayAfter ?? dayFirst));
  const at = withClock(day, clock);
  // "Jan 2" read in late December is next year's.
  if (at >= now - DAY) return at;
  day.setFullYear(day.getFullYear() + 1);
  return withClock(day, clock);
}

function daysUntil(name: string, today: Date): number {
  const target = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(name.toLowerCase());
  return (target - today.getDay() + 7) % 7;
}

function withClock(day: Date, { hours, minutes }: Clock): number {
  const at = new Date(day);
  at.setHours(hours, minutes, 0, 0);
  return at.getTime();
}
