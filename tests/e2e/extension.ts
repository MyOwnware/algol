import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, type BrowserContext, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";

declare const chrome: typeof browser;
declare global {
  var algolErrors: string[] | undefined;
}

const EXTENSION = fileURLToPath(new URL("../../.output/chrome-mv3", import.meta.url));
export const CLAUDE_AI = "rwppv331jlwc";

export function fixture(name: string): Record<string, unknown> {
  const file = new URL(`../fixtures/status/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
}

export interface Feed {
  status: number;
  body: unknown;
}

export function okFeeds(): Record<string, Feed> {
  return {
    "status.openai.com": { status: 200, body: fixture("statuspage-openai") },
    "status.claude.com": { status: 200, body: fixture("statuspage-claude") },
    "www.google.com": { status: 200, body: fixture("google-workspace") },
    "status.perplexity.com": { status: 200, body: fixture("statuspage-openai") },
  };
}

export function claudeDownFeeds(): Record<string, Feed> {
  return downFeeds(["claude"]);
}

function statuspageDown(name: string, ids: string[]): Feed {
  const body = fixture(name);
  const components = body.components as { id: string; status: string }[];
  body.components = components.map((c) =>
    ids.includes(c.id) ? { ...c, status: "major_outage" } : c,
  );
  return { status: 200, body };
}

const GEMINI_DOWN: Feed = {
  status: 200,
  body: [
    {
      affected_products: [{ id: "npdyhgECDJ6tB66MxXyo", title: "Gemini" }],
      begin: "2026-01-01T00:00:00+00:00",
      external_desc: "Gemini is unavailable",
      modified: "2026-01-01T00:00:00+00:00",
      status_impact: "SERVICE_OUTAGE",
      uri: "incidents/lorem",
    },
  ],
};

const DOWN: Record<string, [string, Feed]> = {
  chatgpt: [
    "status.openai.com",
    statuspageDown("statuspage-openai", [
      "01JMXBNJXGV1T5GT2M9XA83XNG",
      "01JMXBNJXG1S2D9V65P1ZZTD94",
    ]),
  ],
  claude: ["status.claude.com", statuspageDown("statuspage-claude", [CLAUDE_AI])],
  gemini: ["www.google.com", GEMINI_DOWN],
};

// Every poll reads the same feeds, so these statuses hold however often the background polls.
export function downFeeds(services: string[]): Record<string, Feed> {
  const down = services.map((id) => {
    const entry = DOWN[id];
    if (entry === undefined) throw new Error(`No down feed for ${id}`);
    return entry;
  });
  return { ...okFeeds(), ...Object.fromEntries(down) };
}

export interface SitePage {
  html: string;
  headers?: Record<string, string>;
}

export function sitePage(name: string, headers?: Record<string, string>): SitePage {
  const file = new URL(`../fixtures/sites/${name}.html`, import.meta.url);
  return { html: readFileSync(file, "utf8"), headers };
}

export interface Launched {
  context: BrowserContext;
  worker: Worker;
  consoleErrors: string[];
  feedHits: Record<string, number>;
  otherRequests: string[];
}

// Starting offline makes the install poll skip, so every feed request happens after the
// routes below exist and never reaches a real server.
export async function launch(
  feeds: Record<string, Feed>,
  pages: Record<string, SitePage> = {},
  // A folder kept between launches makes the second one a restart, not a new install.
  profile = "",
): Promise<Launched> {
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    offline: true,
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
    ],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const launched: Launched = {
    context,
    worker,
    consoleErrors: [],
    feedHits: {},
    otherRequests: [],
  };
  worker.on("console", (message) => {
    if (message.type() === "error") launched.consoleErrors.push(message.text());
  });
  context.on("request", (request) => {
    const url = new URL(request.url());
    const routed = url.hostname in feeds || url.hostname in pages;
    if (url.protocol !== "chrome-extension:" && !routed) {
      launched.otherRequests.push(request.url());
    }
  });
  await context.route("https://**/*", async (route) => {
    const host = new URL(route.request().url()).hostname;
    const page = pages[host];
    if (page !== undefined) {
      await route.fulfill({ contentType: "text/html", headers: page.headers, body: page.html });
      return;
    }
    const feed = feeds[host];
    if (feed === undefined) return route.abort();
    launched.feedHits[host] = (launched.feedHits[host] ?? 0) + 1;
    await route.fulfill({
      status: feed.status,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify(feed.body),
    });
  });
  await context.setOffline(false);
  return launched;
}

// Runs the status poll now and records errors in the background into algolErrors.
export async function pollNow(worker: Worker): Promise<void> {
  await expect.poll(() => worker.evaluate(() => chrome.alarms.get("status-poll"))).toBeTruthy();
  await worker.evaluate(() => {
    globalThis.algolErrors = [];
    const record = (message: string) => globalThis.algolErrors?.push(message);
    self.addEventListener("error", (event) => record(event.message));
    self.addEventListener("unhandledrejection", (event) => record(String(event.reason)));
    void chrome.alarms.create("status-poll", { when: Date.now() });
  });
}
