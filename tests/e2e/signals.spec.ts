import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import { expectClean, open, send, siteCase, typeDraft, drafts, type SiteCase } from "./chat";
import { okFeeds, pollNow, sitePage, type SitePage } from "./extension";

declare const chrome: typeof browser;

const claude = siteCase("Claude");
const chatgpt = siteCase("ChatGPT signed out");
const gemini = siteCase("Gemini");

// The sites' own rule for text only screen readers get.
const SR_ONLY =
  "<style>.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}</style>";

function signalFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/signals/${name}.html`, import.meta.url), "utf8");
}

// The notice waits in a <template>, parsed with the page: Gemini's Trusted Types forbid
// building markup from a string later.
function withNotice(site: SiteCase, html: string): Record<string, SitePage> {
  const page = sitePage(site.fixture, { "content-security-policy": site.csp });
  const template = `<template id="notice">${SR_ONLY}${html}</template></body>`;
  return {
    [new URL(site.url).hostname]: { ...page, html: page.html.replace("</body>", template) },
  };
}

async function showNotice(page: Page): Promise<void> {
  await page.evaluate(() => {
    const template = document.querySelector<HTMLTemplateElement>("template#notice");
    if (template === null) throw new Error("No notice template");
    (document.querySelector("main") ?? document.body).prepend(template.content.cloneNode(true));
  });
}

function pill(page: Page, name: string | RegExp = "This AI is having problems"): Locator {
  return page.getByRole("region", { name });
}

async function signals(worker: Worker): Promise<unknown> {
  return worker.evaluate(async () => (await chrome.storage.local.get("pageSignals")).pageSignals);
}

async function badge(worker: Worker): Promise<string> {
  return worker.evaluate(() => chrome.action.getBadgeText({}));
}

async function statusOf(worker: Worker, service: string): Promise<string | undefined> {
  return worker.evaluate(async (id) => {
    const { statusCache } = await chrome.storage.local.get<{
      statusCache?: Record<string, { status: string }>;
    }>("statusCache");
    return statusCache?.[id]?.status;
  }, service);
}

// The service id behind a fixture: "chatgpt-signed-out" is ChatGPT.
function serviceOf(site: SiteCase): string {
  return site.fixture.split("-")[0] ?? site.fixture;
}

async function openOk(site: SiteCase, notice: string, others: Record<string, SitePage> = {}) {
  const opened = await open(site, okFeeds(), { ...withNotice(site, notice), ...others });
  await pollNow(opened.launched.worker);
  await expect.poll(() => statusOf(opened.launched.worker, serviceOf(site))).toBe("ok");
  return opened;
}

async function openPopup(page: Page, worker: Worker): Promise<Page> {
  const popup = await page.context().newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  return popup;
}

for (const [site, name, service] of [
  [claude, "claude-error", "Claude"],
  [chatgpt, "chatgpt-error", "ChatGPT"],
  [gemini, "gemini-error", "Gemini"],
] as const) {
  test(`${site.name}: the captured error shows the pill, and the popup says slow`, async () => {
    const opened = await openOk(site, signalFixture(name));
    const { launched, page } = opened;
    await showNotice(page);

    await expect(pill(page)).toBeVisible();
    // Only the kind and a timestamp are kept: no page text.
    const stored = (await signals(launched.worker)) as Record<string, unknown>;
    expect(stored).toEqual({ [serviceOf(site)]: { error: { seenAt: expect.any(Number) } } });
    await expect.poll(() => badge(launched.worker)).toBe("1");
    const popup = await openPopup(page, launched.worker);
    await expect(popup.getByRole("link", { name: `${service} Slow` })).toBeVisible();
    await expect(popup.getByText(`${service} is slow`)).toBeVisible();
    expectClean(opened);
    await launched.context.close();
  });
}

// Playwright's clock only reaches the page's own scripts, not the content script, so this
// waits the real 20 seconds.
test("ChatGPT signed in: an interrupted connection that stays shows the pill", async () => {
  test.setTimeout(60_000);
  const signedIn = siteCase("ChatGPT");
  const opened = await openOk(signedIn, signalFixture("chatgpt-recovery"));
  const { launched, page } = opened;
  await showNotice(page);
  await page.waitForTimeout(15_000);
  expect(await signals(launched.worker)).toBeUndefined();
  await expect(pill(page)).toHaveCount(0);

  await expect(pill(page)).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => badge(launched.worker)).toBe("1");
  expectClean(opened);
  await launched.context.close();
});

test("no status page answers: a page error alone shows the pill and Slow", async () => {
  const opened = await open(claude, {}, withNotice(claude, signalFixture("claude-error")));
  const { launched, page } = opened;
  await pollNow(launched.worker);
  await expect.poll(() => launched.otherRequests.length).toBeGreaterThan(0);
  await expect.poll(() => statusOf(launched.worker, "claude")).toBe("unknown");
  await showNotice(page);

  await expect(pill(page)).toBeVisible();
  await expect.poll(() => badge(launched.worker)).toBe("1");
  const popup = await openPopup(page, launched.worker);
  await expect(popup.getByRole("link", { name: "Claude Slow" })).toBeVisible();
  await expect(popup.getByText(/^Errors on the chat page · /)).toBeVisible();
  await expect(popup.getByText(/^Checked /)).toHaveCount(0);
  await launched.context.close();
});

test("Gemini offline: the same message is the user's network, not a signal", async () => {
  const opened = await openOk(gemini, signalFixture("gemini-error"));
  const { launched, page } = opened;
  await launched.context.setOffline(true);
  await showNotice(page);
  await expect(page.getByText("Something went wrong (4)")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await signals(launched.worker)).toBeUndefined();
  await expect(pill(page)).toHaveCount(0);
  await launched.context.setOffline(false);
  await launched.context.close();
});

test("an answer after the user's prompt ends the error", async () => {
  const opened = await openOk(claude, signalFixture("claude-error"));
  const { launched, page } = opened;
  await showNotice(page);
  await expect.poll(() => badge(launched.worker)).toBe("1");

  await typeDraft(opened, ["line one"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);
  await send(page, claude, "line one");
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(0);
  await page.evaluate(() => {
    const answer = document.createElement("div");
    answer.dataset.replyWords = "true";
    answer.append(Object.assign(document.createElement("p"), { textContent: "lorem" }));
    document.querySelector("main")?.prepend(answer);
  });

  await expect.poll(() => signals(launched.worker)).toEqual({});
  await expect.poll(() => badge(launched.worker)).toBe("");
  await expect(pill(page)).toHaveCount(0);
  expectClean(opened);
  await launched.context.close();
});

// Like the page writes it: "3:05 PM" in the browser's time zone, an hour and a bit away.
function resetText(at: Date): string {
  const hours = at.getHours() % 12 === 0 ? 12 : at.getHours() % 12;
  const minutes = String(at.getMinutes()).padStart(2, "0");
  return `${String(hours)}:${minutes} ${at.getHours() < 12 ? "AM" : "PM"}`;
}

test("a usage limit: countdown in the popup, the pill, and the target skips that AI", async () => {
  const resetAt = new Date(Date.now() + 75 * 60_000);
  const limit = `<p><span>5-hour limit reached</span> ∙ <span>resets ${resetText(resetAt)}</span></p>`;
  const others = { ...withNotice(chatgpt, signalFixture("chatgpt-error")) };
  const opened = await openOk(claude, limit, others);
  const { launched, page } = opened;
  await showNotice(page);

  await expect(pill(page, /^Claude limit reached · resets /)).toBeVisible();
  await expect(
    pill(page, /^Claude limit reached/).getByRole("button", { name: "Switch to ChatGPT" }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("pill-limit-claude.png") });
  // A limit is the user's own, not an outage: the badge stays as it was.
  expect(await badge(launched.worker)).toBe("");

  const popup = await openPopup(page, launched.worker);
  await expect(popup.getByText("Claude limit reached")).toBeVisible();
  await expect(popup.getByText(/^1:1\d:\d\d$/)).toBeVisible();
  await expect(popup.getByText(/^until reset at /)).toBeVisible();
  await expect(popup.getByRole("link", { name: /^Claude Limit · 1h 1\dm$/ })).toBeVisible();
  for (const scheme of ["light", "dark"] as const) {
    await popup.emulateMedia({ colorScheme: scheme });
    await popup
      .locator("body")
      .screenshot({ path: test.info().outputPath(`popup-limit-${scheme}.png`) });
  }

  // ChatGPT fails too: its pill skips Claude, the first pinned AI, for Gemini.
  const chat = await launched.context.newPage();
  await chat.goto(chatgpt.url);
  await showNotice(chat);
  await expect(pill(chat).getByRole("button", { name: "Switch to Gemini" })).toBeVisible();
  expectClean(opened);
  await launched.context.close();
});
