import { expect, test, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import { claudeDownFeeds, launch, okFeeds } from "./extension";

declare const chrome: typeof browser;
declare global {
  var algolErrors: string[] | undefined;
}

async function pollNow(worker: Worker): Promise<void> {
  await expect.poll(() => worker.evaluate(() => chrome.alarms.get("status-poll"))).toBeTruthy();
  await worker.evaluate(() => {
    globalThis.algolErrors = [];
    const record = (message: string) => globalThis.algolErrors?.push(message);
    self.addEventListener("error", (event) => record(event.message));
    self.addEventListener("unhandledrejection", (event) => record(String(event.reason)));
    void chrome.alarms.create("status-poll", { when: Date.now() });
  });
}

async function badge(worker: Worker) {
  return worker.evaluate(async () => ({
    title: await chrome.action.getTitle({}),
    text: await chrome.action.getBadgeText({}),
    color: await chrome.action.getBadgeBackgroundColor({}),
  }));
}

async function expectBadge(
  worker: Worker,
  consoleErrors: string[],
  expected: { title: string | RegExp; text: string; color: number[] },
) {
  await expect.poll(async () => (await badge(worker)).title).toMatch(expected.title);
  expect(await badge(worker)).toMatchObject({ text: expected.text, color: expected.color });
  expect(await worker.evaluate(() => globalThis.algolErrors)).toEqual([]);
  expect(consoleErrors).toEqual([]);
}

const GREEN = [21, 128, 61, 255];
const GREY = [113, 113, 107, 255];
const RED = [180, 35, 24, 255];

test("all feeds ok: every pinned service works", async () => {
  const { context, worker, consoleErrors } = await launch(okFeeds());
  await pollNow(worker);
  await expectBadge(worker, consoleErrors, {
    title: "Claude: Working · ChatGPT: Working · Gemini: Working",
    text: "",
    color: GREEN,
  });
  await context.close();
});

test("claude feed returns HTTP 500: claude is unknown, grey, no number", async () => {
  const feeds = { ...okFeeds(), "status.claude.com": { status: 500, body: "oops" } };
  const { context, worker, consoleErrors } = await launch(feeds);
  await pollNow(worker);
  await expectBadge(worker, consoleErrors, {
    title: "Claude: Unknown · ChatGPT: Working · Gemini: Working",
    text: "",
    color: GREY,
  });
  const cache = await worker.evaluate(() => chrome.storage.local.get("statusCache"));
  expect(cache.statusCache).toMatchObject({ claude: { status: "unknown", failures: 1 } });
  await context.close();
});

test("claude.ai component has a major outage: badge 1, red", async () => {
  const { context, worker, consoleErrors } = await launch(claudeDownFeeds());
  await pollNow(worker);
  await expectBadge(worker, consoleErrors, { title: /^Claude: Down · /, text: "1", color: RED });
  await context.close();
});
