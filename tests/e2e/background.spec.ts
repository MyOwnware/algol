import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, test, type BrowserContext, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";

declare const chrome: typeof browser;
declare global {
  var algolErrors: string[] | undefined;
}

const EXTENSION = fileURLToPath(new URL("../../.output/chrome-mv3", import.meta.url));
const CLAUDE_AI = "rwppv331jlwc";

function fixture(name: string): Record<string, unknown> {
  const file = new URL(`../fixtures/status/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
}

type Feed = { status: number; body: unknown };

function okFeeds(): Record<string, Feed> {
  return {
    "status.openai.com": { status: 200, body: fixture("statuspage-openai") },
    "status.claude.com": { status: 200, body: fixture("statuspage-claude") },
    "www.google.com": { status: 200, body: fixture("google-workspace") },
    "status.perplexity.com": { status: 200, body: fixture("statuspage-openai") },
  };
}

// Starting offline makes the install poll skip, so every feed request happens after the
// routes below exist and never reaches a real server.
async function launch(
  feeds: Record<string, Feed>,
): Promise<{ context: BrowserContext; worker: Worker; consoleErrors: string[] }> {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    offline: true,
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
    ],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const consoleErrors: string[] = [];
  worker.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await context.route("https://**/*", async (route) => {
    const feed = feeds[new URL(route.request().url()).hostname];
    if (feed === undefined) return route.abort();
    await route.fulfill({
      status: feed.status,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify(feed.body),
    });
  });
  await context.setOffline(false);
  return { context, worker, consoleErrors };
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
  const claude = fixture("statuspage-claude");
  const components = claude.components as { id: string; status: string }[];
  claude.components = components.map((c) =>
    c.id === CLAUDE_AI ? { ...c, status: "major_outage" } : c,
  );
  const { context, worker, consoleErrors } = await launch({
    ...okFeeds(),
    "status.claude.com": { status: 200, body: claude },
  });
  await pollNow(worker);
  await expectBadge(worker, consoleErrors, { title: /^Claude: Down · /, text: "1", color: RED });
  await context.close();
});
