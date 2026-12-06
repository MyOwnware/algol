import { describe, expect, it } from "vitest";
import type { ServiceId } from "@/core/services";
import { MAX_NOTICE_LENGTH, classifyNotice, normalizeNotice } from "@/signals/notice";
import { sites } from "@/sites/site";

// Saturday 5 December 2026, 14:00 in the test's own time zone, like the sites' times.
const NOW = new Date(2026, 11, 5, 14, 0).getTime();
const at = (day: number, hours: number, minutes = 0) =>
  new Date(2026, 11, day, hours, minutes).getTime();

function classify(service: ServiceId, text: string) {
  const site = sites.find((s) => s.service === service);
  if (site === undefined) throw new Error(`No site ${service}`);
  return classifyNotice(site.notices, text, NOW);
}

// Texts seen on the pages on 2026-12-05 first, then those from help centres and user reports.
describe.each([
  ["chatgpt", "Chat stopped unexpectedly", { kind: "error" }],
  ["chatgpt", "Unable to connect", { kind: "error" }],
  ["gemini", "Something went wrong (4)", { kind: "error" }],
  ["claude", "Approaching session limit", { kind: "warning" }],
  ["claude", "Approaching weekly limit", { kind: "warning" }],
  ["claude", "You've used 90% of your weekly limit", { kind: "warning" }],
  ["claude", "You’ve used 90% of your session limit", { kind: "warning" }],
  [
    "claude",
    "5 messages remaining until 5pm",
    { kind: "warning", remaining: 5, resetAt: at(5, 17) },
  ],
  ["claude", "5-hour limit reached - resets 3:00 PM", { kind: "limit", resetAt: at(5, 15) }],
  ["claude", "5-hour limit reached ∙ resets 5am", { kind: "limit", resetAt: at(6, 5) }],
  ["claude", "5-hour limit reached", { kind: "limit" }],
  [
    "claude",
    "You've reached your weekly limit. It resets Monday at 9:00 AM.",
    { kind: "limit", resetAt: at(7, 9) },
  ],
  [
    "claude",
    "Claude usage limit reached. Your limit will reset at 3pm",
    { kind: "limit", resetAt: at(5, 15) },
  ],
  [
    "claude",
    "5-hour limit resets 6:00 PM - continuing with usage credits",
    { kind: "warning", resetAt: at(5, 18) },
  ],
  [
    "claude",
    "Now using credits. Your plan limit resets Tuesday at 10:00 AM",
    { kind: "warning", resetAt: at(8, 10) },
  ],
  [
    "claude",
    "Due to unexpected capacity constraints, Claude is unable to respond to your message. Please try again soon.",
    { kind: "error" },
  ],
  ["claude", "Claude's response could not be fully generated", { kind: "error" }],
  ["chatgpt", "Something went wrong.", { kind: "error" }],
  ["chatgpt", "A network error occurred.", { kind: "error" }],
  ["chatgpt", "An error occurred while connecting to the websocket.", { kind: "error" }],
  ["chatgpt", "There was an error generating a response.", { kind: "error" }],
  ["chatgpt", "Hmm…something seems to have gone wrong.", { kind: "error" }],
  ["chatgpt", "You've hit your limit. Please try again later.", { kind: "limit" }],
  ["chatgpt", "You've reached your usage limit", { kind: "limit" }],
  [
    "chatgpt",
    "Your message limit will reset in 24 hours",
    { kind: "limit", resetAt: NOW + 24 * 3_600_000 },
  ],
  [
    "chatgpt",
    "You've hit the Free plan limit for GPT-4o. Responses will use another model until your limit resets after 5:55 PM.",
    { kind: "warning", resetAt: at(5, 17, 55) },
  ],
  ["gemini", "Something went wrong (1076)", { kind: "error" }],
  ["gemini", "Something went wrong. Please try again later.", { kind: "error" }],
  ["gemini", "Something went wrong. Try again later.", { kind: "error" }],
  [
    "gemini",
    "You've reached your limit on 2.5 Pro until Dec 6, 5:17 PM. Upgrade for higher limits.",
    { kind: "warning", resetAt: at(6, 17, 17) },
  ],
  [
    "gemini",
    "You've reached your limit on 2.5 Pro until 6 Dec, 17:36. Upgrade for higher limits.",
    { kind: "warning", resetAt: at(6, 17, 36) },
  ],
  // Months away: the date is read, and a reset that far is not believed.
  [
    "gemini",
    "You’ve reached your limit on 2.5 Pro until Sep 10, 5:17 PM. Upgrade for higher limits.",
    { kind: "warning" },
  ],
  ["gemini", "You've reached your usage limit", { kind: "limit" }],
] as const)("on %s, %j", (service, text, expected) => {
  it("is classified", () => {
    expect(classify(service, text)).toEqual(expected);
  });
});

describe.each([
  [
    "claude",
    "Your message will exceed the length limit for this chat. Try attaching fewer or smaller files or starting a new conversation.",
  ],
  ["chatgpt", "There was a problem preparing your chat."],
  ["chatgpt", "We detect suspicious activity."],
  ["chatgpt", "Unusual Activity Detected"],
  ["chatgpt", "You've reached the maximum length for this conversation"],
  ["gemini", "You've reached your limit for chats with files"],
] as const)("on %s, %j", (service, text) => {
  it("is known and ignored", () => {
    expect(classify(service, text)).toBe("ignore");
  });
});

describe("classifyNotice", () => {
  it.each([
    ["an empty text", "  "],
    ["another text", "Hello there"],
    ["a notice inside a longer sentence", "Why does it say Something went wrong?"],
    ["a text as long as a paragraph", `Something went wrong.${" ".repeat(MAX_NOTICE_LENGTH)}x`],
    ["the stalled answer, which is not an error", "This may take a while..."],
  ])("finds nothing in %s", (_, text) => {
    expect(classify("chatgpt", text)).toBeUndefined();
  });

  it.each([
    "Connection interrupted. Waiting for the complete answer",
    "Connection interrupted. Waiting for the complete answer…",
  ])("knows ChatGPT is retrying from %j", (text) => {
    expect(classify("chatgpt", text)).toBe("recovering");
  });

  it("keeps each site's messages to that site", () => {
    expect(classify("claude", "Chat stopped unexpectedly")).toBeUndefined();
  });
});

describe("normalizeNotice", () => {
  it("unifies quotes, dashes, dots and spaces", () => {
    expect(normalizeNotice(" You’ve  “hit”\n5 ∙ 6 · 7 – 8 — 9 • 10… ")).toBe(
      `You've "hit" 5 - 6 - 7 - 8 - 9 - 10...`,
    );
  });
});
