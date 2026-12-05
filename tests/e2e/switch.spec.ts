import { expect, test, type Locator, type Page, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import {
  DRAFT,
  boxText,
  drafts,
  cursorAtEnd,
  expectClean,
  open,
  pageFor,
  recordConsole,
  siteCase,
  toast,
  typeDraft,
  type Opened,
  type SiteCase,
} from "./chat";
import { claudeDownFeeds, okFeeds, pollNow, type SitePage } from "./extension";

declare const chrome: typeof browser;

const claude = siteCase("Claude");
const chatgpt = siteCase("ChatGPT");

// A page of its own to read the clipboard from, since the chat pages may not.
const READER_HOST = "clipboard.test";
const READER: SitePage = { html: "<!doctype html><title>Clipboard</title>" };

// claude.ai turns the Clipboard API off; the target here does the same, so copying must
// work without it.
const NO_BOX: SitePage = {
  html: "<!doctype html><title>ChatGPT</title><main><p>lorem</p></main>",
  headers: { "permissions-policy": "clipboard-read=(), clipboard-write=()" },
};

function pill(page: Page): Locator {
  return page.getByRole("region", { name: "This AI is having problems" });
}

async function statusOf(worker: Worker, service: string): Promise<string | undefined> {
  return worker.evaluate(async (id) => {
    const { statusCache } = await chrome.storage.local.get<{
      statusCache?: Record<string, { status: string }>;
    }>("statusCache");
    return statusCache?.[id]?.status;
  }, service);
}

async function transfers(worker: Worker): Promise<string[]> {
  const stored = await worker.evaluate(() => chrome.storage.session.get(null));
  return Object.keys(stored).filter((key) => key.startsWith("transfer:"));
}

// Claude is down and the user has a prompt in the box.
async function claudeDown(pages: Record<string, SitePage> = pageFor(chatgpt)) {
  const opened = await open(claude, claudeDownFeeds(), { ...pages, [READER_HOST]: READER });
  await pollNow(opened.launched.worker);
  await expect.poll(() => statusOf(opened.launched.worker, "claude")).toBe("down");
  return opened;
}

async function switchToNewTab({ launched, page }: Opened): Promise<Page> {
  const opening = launched.context.waitForEvent("page");
  await pill(page).getByRole("button", { name: "Switch to ChatGPT" }).click();
  const target = await opening;
  await target.waitForLoadState();
  return target;
}

async function shoot(target: Locator | Page, page: Page, name: string): Promise<void> {
  await page.emulateMedia({ colorScheme: "light" });
  await target.screenshot({ path: test.info().outputPath(`${name}-light.png`) });
  await page.emulateMedia({ colorScheme: "dark" });
  await target.screenshot({ path: test.info().outputPath(`${name}-dark.png`) });
  await page.emulateMedia({ colorScheme: "light" });
}

function overlaps(a: DOMRectLike, b: DOMRectLike): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

type DOMRectLike = { x: number; y: number; width: number; height: number };

test("Claude is down: the pill moves the prompt to a new ChatGPT tab, unsent", async () => {
  const opened = await claudeDown();
  const { launched, page } = opened;
  await typeDraft(opened, ["line one", "line two"]);

  await expect(pill(page)).toBeVisible();
  const pillBox = await pill(page).boundingBox();
  const sendBox = await page.getByRole("button", { name: "Send message" }).boundingBox();
  const promptBox = await opened.box.boundingBox();
  if (pillBox === null || sendBox === null || promptBox === null) throw new Error("Not laid out");
  expect(overlaps(pillBox, sendBox)).toBe(false);
  expect(overlaps(pillBox, promptBox)).toBe(false);

  const tabsBefore = launched.context.pages();
  const target = await switchToNewTab(opened);
  const targetConsole = recordConsole(target);
  const moved = toast(target, "Prompt moved from Claude");
  await expect(moved).toBeVisible();
  await expect(moved).toContainText("Review it and press send.");
  const targetBox = target.locator(chatgpt.box);
  expect(await boxText(targetBox)).toBe(DRAFT);
  expect(await cursorAtEnd(targetBox)).toBe(true);
  // Nothing was sent: the conversation still has only the fixture's own message.
  await expect(target.locator(chatgpt.message)).toHaveCount(1);
  expect(await transfers(launched.worker)).toEqual([]);
  await shoot(moved, target, "toast-moved");

  // Exactly one new tab, and the source tab is left as it was.
  expect(launched.context.pages()).toEqual([...tabsBefore, target]);
  expect(target.url()).toBe(chatgpt.url);
  expect(page.url()).toBe(claude.url);
  expect(await boxText(opened.box)).toBe(DRAFT);
  await expect(page.locator(claude.message)).toHaveCount(1);
  await expect(pill(page)).toBeVisible();

  expectClean(opened, targetConsole);
  await launched.context.close();
});

const MAIN_SITES = ["ChatGPT", "Claude", "Gemini"];
const TOP_BAND = 80;

// Waits for the first status check, so a later one cannot overwrite these statuses.
async function setStatuses(worker: Worker, down: string[]): Promise<void> {
  await pollNow(worker);
  await expect.poll(() => statusOf(worker, "claude")).toBe("ok");
  await worker.evaluate((ids) => {
    const entry = (status: string) => ({ status, fetchedAt: Date.now(), failures: 0 });
    const services = ["claude", "chatgpt", "gemini"];
    const statusCache = Object.fromEntries(
      services.map((id) => [id, entry(ids.includes(id) ? "down" : "ok")]),
    );
    return chrome.storage.local.set({ statusCache });
  }, down);
}

async function rectOf(locator: Locator): Promise<DOMRectLike> {
  const rect = await locator.boundingBox();
  if (rect === null) throw new Error("Not laid out");
  return rect;
}

// Above the prompt area, clear of the box, the send button, the site's top bar and any
// other Algol element, and inside the window.
async function expectPlaced(page: Page, site: SiteCase, shown: Locator, others: Locator[] = []) {
  const rect = await rectOf(shown);
  const box = await rectOf(page.locator(site.box));
  const sendButton = await rectOf(page.getByRole("button", { name: /^Send/ }));
  expect(rect.y + rect.height).toBeLessThanOrEqual(box.y);
  expect(overlaps(rect, sendButton)).toBe(false);
  expect(rect.y).toBeGreaterThanOrEqual(TOP_BAND);
  expect(rect.x).toBeGreaterThanOrEqual(0);
  expect(rect.x + rect.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  for (const other of others) expect(overlaps(rect, await rectOf(other))).toBe(false);
}

for (const name of MAIN_SITES) {
  const site = siteCase(name);
  const service = site.fixture;

  test(`${name}: the restore toast, the pill and a notice sit above the prompt area`, async () => {
    const opened = await open(site);
    const { launched, page } = opened;
    await typeDraft(opened, ["line one"]);
    await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

    await page.reload();
    await expect(toast(page)).toBeVisible();
    await expectPlaced(page, site, toast(page));
    await shoot(page, page, `toast-restore-${service}`);
    await toast(page).getByRole("button", { name: "Dismiss" }).click();

    await setStatuses(launched.worker, [service]);
    await expect(pill(page)).toBeVisible();
    await expectPlaced(page, site, pill(page));
    await shoot(page, page, `pill-${service}`);

    await pill(page)
      .getByRole("button", { name: /^Switch to/ })
      .click();
    const notice = toast(page, "Nothing to move: the prompt box is empty");
    await expect(notice).toBeVisible();
    await expectPlaced(page, site, notice, [pill(page)]);
    await expectPlaced(page, site, pill(page), [notice]);
    await shoot(page, page, `toast-nothing-${service}`);
    expectClean(opened);
    await launched.context.close();
  });

  test(`${name}: the "moved" toast sits above the prompt area`, async () => {
    const source = siteCase(name === "Claude" ? "ChatGPT" : "Claude");
    const opened = await open(source, okFeeds(), pageFor(site));
    const { launched, page } = opened;
    await setStatuses(
      launched.worker,
      ["claude", "chatgpt", "gemini"].filter((id) => id !== service),
    );
    await typeDraft(opened, ["line one"]);
    const opening = launched.context.waitForEvent("page");
    await pill(page)
      .getByRole("button", { name: `Switch to ${name}` })
      .click();
    const target = await opening;
    const targetConsole = recordConsole(target);
    const moved = toast(target, `Prompt moved from ${source.name}`);
    await expect(moved).toBeVisible();
    await expectPlaced(target, site, moved);
    await shoot(target, target, `toast-moved-${service}`);
    expectClean(opened, targetConsole);
    await launched.context.close();
  });
}

test("on a 320 px wide window the toast fits and stays clear of the prompt area", async () => {
  const opened = await open(claude);
  const { launched, page } = opened;
  await page.setViewportSize({ width: 320, height: 640 });
  await typeDraft(opened, ["line one"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);
  await page.reload();
  await expect(toast(page)).toBeVisible();
  await expectPlaced(page, claude, toast(page));
  await shoot(page, page, "toast-narrow");
  expectClean(opened);
  await launched.context.close();
});

test("all feeds ok: no pill", async () => {
  const opened = await open(claude, okFeeds());
  await pollNow(opened.launched.worker);
  await expect.poll(() => statusOf(opened.launched.worker, "claude")).toBe("ok");
  await typeDraft(opened, ["line one"]);
  await opened.page.waitForTimeout(1_000);
  await expect(pill(opened.page)).toHaveCount(0);
  expectClean(opened);
  await opened.launched.context.close();
});

test("an empty prompt box: the pill says there is nothing to move", async () => {
  const opened = await claudeDown();
  const tabs = opened.launched.context.pages().length;
  await pill(opened.page).getByRole("button", { name: "Switch to ChatGPT" }).click();
  await expect(toast(opened.page, "Nothing to move: the prompt box is empty")).toBeVisible();
  expect(opened.launched.context.pages()).toHaveLength(tabs);
  expectClean(opened);
  await opened.launched.context.close();
});

test("the target page has no prompt box: the prompt can be copied instead", async () => {
  test.setTimeout(60_000);
  const opened = await claudeDown({ "chatgpt.com": NO_BOX });
  const { launched } = opened;
  await typeDraft(opened, ["line one", "line two"]);
  const target = await switchToNewTab(opened);
  const targetConsole = recordConsole(target);

  const failed = toast(target, "Couldn't paste your prompt.");
  await expect(failed).toBeVisible({ timeout: 20_000 });
  // No prompt box: the bottom-right corner, clear of the site's top bar.
  const rect = await rectOf(failed);
  const viewport = target.viewportSize() ?? { width: 0, height: 0 };
  expect(rect.x + rect.width).toBe(viewport.width - 16);
  expect(rect.y + rect.height).toBe(viewport.height - 16);
  expect(rect.y).toBeGreaterThanOrEqual(TOP_BAND);
  await shoot(target, target, "toast-paste-failed");
  await failed.getByRole("button", { name: "Copy prompt" }).click();
  await expect(failed).toHaveCount(0);

  const origin = `https://${READER_HOST}`;
  await launched.context.grantPermissions(["clipboard-read"], { origin });
  const reader = await launched.context.newPage();
  await reader.goto(`${origin}/`);
  await reader.bringToFront();
  expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(DRAFT);

  expectClean(opened, targetConsole);
  await launched.context.close();
});

test("a transfer can only be claimed by the tab it was made for", async () => {
  const opened = await open(chatgpt);
  const { launched } = opened;
  await launched.worker.evaluate(() =>
    chrome.storage.session.set({
      "transfer:999999": { text: "line one", from: "claude", createdAt: Date.now() },
    }),
  );
  const other = await launched.context.newPage();
  const otherConsole = recordConsole(other);
  await other.goto(chatgpt.url);
  await other.waitForTimeout(2_000);
  expect(await transfers(launched.worker)).toEqual(["transfer:999999"]);
  expect(await boxText(other.locator(chatgpt.box))).toBe("");
  await expect(toast(other, "Prompt moved from Claude")).toHaveCount(0);
  expectClean(opened, otherConsole);
  await launched.context.close();
});
