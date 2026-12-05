import { expect, test, type Locator, type Page, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import { launch, okFeeds, sitePage, type Launched } from "./extension";

declare const chrome: typeof browser;

interface SiteCase {
  name: string;
  url: string;
  fixture: string;
  box: string;
  message: string;
  csp: string;
}

// The CSP headers keep the parts of each site's real policy that could block the toast:
// inline styles, and Trusted Types on Gemini.
const SITES: SiteCase[] = [
  {
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    fixture: "chatgpt",
    box: '[data-composer-input] [contenteditable="true"]',
    message: '[data-user-message-bubble="true"]',
    csp: "default-src 'self'; style-src 'self' 'unsafe-inline'",
  },
  {
    name: "ChatGPT signed out",
    url: "https://chatgpt.com/",
    fixture: "chatgpt-signed-out",
    box: 'textarea[name="prompt"]',
    message: '[data-user-message-bubble="true"]',
    csp: "default-src 'self'; style-src 'self' 'unsafe-inline'",
  },
  {
    name: "Claude",
    url: "https://claude.ai/new",
    fixture: "claude",
    box: '[data-testid="chat-input"]',
    message: '[data-testid="user-message"]',
    csp: "default-src 'none'; script-src-attr 'none'; style-src 'unsafe-inline'",
  },
  {
    name: "Gemini",
    url: "https://gemini.google.com/app",
    fixture: "gemini",
    box: "rich-textarea .ql-editor",
    message: "user-query-content",
    csp: "default-src 'none'; style-src 'unsafe-inline', require-trusted-types-for 'script'",
  },
];

const DRAFT = "line one\nline two";

interface Opened {
  launched: Launched;
  page: Page;
  box: Locator;
  pageConsole: string[];
}

async function open(site: SiteCase): Promise<Opened> {
  const host = new URL(site.url).hostname;
  const launched = await launch(okFeeds(), {
    [host]: sitePage(site.fixture, { "content-security-policy": site.csp }),
  });
  const page = await launched.context.newPage();
  const pageConsole: string[] = [];
  page.on("console", (message) => pageConsole.push(message.text()));
  page.on("pageerror", (error) => pageConsole.push(error.message));
  await page.goto(site.url);
  return { launched, page, box: page.locator(site.box), pageConsole };
}

async function typeDraft({ page, box }: Opened, lines: string[]): Promise<void> {
  await box.click();
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Shift+Enter");
    await page.keyboard.type(line);
  }
}

// Drafts without the tab id, which changes from run to run.
async function drafts(worker: Worker) {
  const stored = await worker.evaluate(() =>
    chrome.storage.session.get<Record<string, { text: string }>>(null),
  );
  return Object.entries(stored).map(([key, { text }]) => ({ key: key.replace(/:\d+$/, ""), text }));
}

function toast(page: Page): Locator {
  return page.getByRole("region", { name: "Restore your unsent prompt?" });
}

async function boxText(box: Locator): Promise<string> {
  return box.evaluate((element: HTMLElement) =>
    element instanceof HTMLTextAreaElement
      ? element.value
      : element.innerText.replace(/\n+/g, "\n").trim(),
  );
}

async function cursorAtEnd(box: Locator): Promise<boolean> {
  return box.evaluate((element) => {
    if (document.activeElement !== element) return false;
    if (element instanceof HTMLTextAreaElement) {
      return element.selectionStart === element.value.length;
    }
    const selection = getSelection();
    if (selection?.focusNode == null || !element.contains(selection.focusNode)) return false;
    const after = document.createRange();
    after.selectNodeContents(element);
    after.setStart(selection.focusNode, selection.focusOffset);
    // The fixture's own indentation may follow the last line.
    return after.toString().trim() === "";
  });
}

async function send(page: Page, site: SiteCase, text: string): Promise<void> {
  await page.evaluate(
    ({ box, message, text }) => {
      const input = document.querySelector(box);
      if (input instanceof HTMLTextAreaElement) input.value = "";
      else input?.replaceChildren(document.createElement("p"));
      const last = [...document.querySelectorAll(message)].at(-1);
      const sent = last?.cloneNode() ?? document.createElement("div");
      sent.textContent = text;
      last?.after(sent);
    },
    { box: site.box, message: site.message, text },
  );
}

function expectClean({ launched, pageConsole }: Opened): void {
  expect(pageConsole.filter((text) => text.includes("line"))).toEqual([]);
  expect(pageConsole.filter((text) => /error/i.test(text))).toEqual([]);
  expect(launched.consoleErrors).toEqual([]);
  expect(launched.otherRequests).toEqual([]);
}

for (const site of SITES) {
  test(`${site.name}: saves the prompt, restores it after a reload, deletes it once sent`, async () => {
    const opened = await open(site);
    const { launched, page, box } = opened;
    const service = site.fixture.replace("-signed-out", "");
    const key = `draft:${service}`;

    await typeDraft(opened, ["line one", "line two"]);
    await expect.poll(() => drafts(launched.worker)).toEqual([{ key, text: DRAFT }]);

    await page.reload();
    await expect(toast(page)).toBeVisible();
    await expect(toast(page)).toContainText(`${String(DRAFT.length)} characters, saved just now`);
    await toast(page).screenshot({
      path: test.info().outputPath(`toast-${site.fixture}-light.png`),
    });
    await page.emulateMedia({ colorScheme: "dark" });
    await toast(page).screenshot({
      path: test.info().outputPath(`toast-${site.fixture}-dark.png`),
    });

    await toast(page).getByRole("button", { name: "Restore" }).click();
    await expect(toast(page)).toHaveCount(0);
    expect(await boxText(box)).toBe(DRAFT);
    expect(await cursorAtEnd(box)).toBe(true);

    await send(page, site, DRAFT);
    await expect.poll(() => drafts(launched.worker)).toEqual([]);
    expectClean(opened);
    await launched.context.close();
  });
}

const claude = SITES.find((site) => site.name === "Claude") as SiteCase;

test("typing while the toast is shown closes it and keeps the typing as the draft", async () => {
  const opened = await open(claude);
  const { launched, page } = opened;
  await typeDraft(opened, ["line one"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

  await page.reload();
  await expect(toast(page)).toBeVisible();
  await typeDraft(opened, ["something new"]);
  await expect(toast(page)).toHaveCount(0);
  await expect
    .poll(() => drafts(launched.worker))
    .toEqual([{ key: "draft:claude", text: "something new" }]);
  expectClean(opened);
  await launched.context.close();
});

test("closing the tab deletes its draft", async () => {
  const opened = await open(claude);
  const { launched, page } = opened;
  await typeDraft(opened, ["line one"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);
  await page.close();
  await expect.poll(() => drafts(launched.worker)).toEqual([]);
  expectClean(opened);
  await launched.context.close();
});

test("no notice when the site restores the same draft itself after load", async () => {
  const opened = await open(claude);
  const { launched, page } = opened;
  await typeDraft(opened, ["line one", "line two"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

  // Like claude.ai, which keeps its own copy: it fills the box after the content script started.
  await page.addInitScript(() => {
    addEventListener("load", () => {
      setTimeout(() => {
        const lines = ["line one", "line two"].map((text) =>
          Object.assign(document.createElement("p"), { textContent: text }),
        );
        document.querySelector('[data-testid="chat-input"]')?.replaceChildren(...lines);
      }, 800);
    });
  });
  await page.reload();
  await expect.poll(() => boxText(opened.box)).toBe(DRAFT);
  // Longer than the one second the box must stay unchanged before Algol decides.
  await page.waitForTimeout(2_000);
  await expect(toast(page)).toHaveCount(0);
  expectClean(opened);
  await launched.context.close();
});

for (const site of SITES) {
  test(`${site.name}: Dismiss deletes the draft, and only typing makes a new one`, async () => {
    const opened = await open(site);
    const { launched, page } = opened;
    await typeDraft(opened, ["line one"]);
    await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

    await page.reload();
    await toast(page).getByRole("button", { name: "Dismiss" }).click();
    await expect(toast(page)).toHaveCount(0);
    await expect.poll(() => drafts(launched.worker)).toEqual([]);

    await page.reload();
    await expect(opened.box).toBeVisible();
    // Longer than the one second the box must stay unchanged before Algol decides.
    await page.waitForTimeout(2_000);
    await expect(toast(page)).toHaveCount(0);

    await typeDraft(opened, ["line one again"]);
    await expect.poll(async () => (await drafts(launched.worker))[0]?.text).toBe("line one again");
    expectClean(opened);
    await launched.context.close();
  });
}

test("a sent draft is deleted even when no user-message selector matches", async () => {
  const site = SITES.find((s) => s.name === "ChatGPT") as SiteCase;
  const opened = await open(site);
  const { launched, page } = opened;
  await page.evaluate((message) => {
    for (const element of document.querySelectorAll(message)) element.remove();
  }, site.message);
  await typeDraft(opened, ["line one", "line two"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

  // A redesign renamed the message markup: the text shows up in an unknown element.
  await page.evaluate((box) => {
    document.querySelector(box)?.replaceChildren(document.createElement("p"));
    const sent = document.createElement("section");
    for (const line of ["line one", "line two"]) {
      sent.append(Object.assign(document.createElement("p"), { textContent: line }));
    }
    document.querySelector("main")?.prepend(sent);
  }, site.box);
  await expect.poll(() => drafts(launched.worker)).toEqual([]);
  expectClean(opened);
  await launched.context.close();
});
