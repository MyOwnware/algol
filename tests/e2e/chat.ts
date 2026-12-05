import { expect, type Locator, type Page, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import { launch, okFeeds, sitePage, type Feed, type Launched, type SitePage } from "./extension";

declare const chrome: typeof browser;

export interface SiteCase {
  name: string;
  url: string;
  fixture: string;
  box: string;
  message: string;
  csp: string;
}

// The CSP headers keep the parts of each site's real policy that could block the toast:
// inline styles, and Trusted Types on Gemini.
export const SITES: SiteCase[] = [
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

export const DRAFT = "line one\nline two";

export interface Opened {
  launched: Launched;
  page: Page;
  box: Locator;
  pageConsole: string[];
}

export function siteCase(name: string): SiteCase {
  const site = SITES.find((s) => s.name === name);
  if (site === undefined) throw new Error(`No site ${name}`);
  return site;
}

export function pageFor(site: SiteCase): Record<string, SitePage> {
  const host = new URL(site.url).hostname;
  return { [host]: sitePage(site.fixture, { "content-security-policy": site.csp }) };
}

export function recordConsole(page: Page): string[] {
  const messages: string[] = [];
  page.on("console", (message) => messages.push(message.text()));
  page.on("pageerror", (error) => messages.push(`Uncaught error: ${error.message}`));
  return messages;
}

export async function open(
  site: SiteCase,
  feeds: Record<string, Feed> = okFeeds(),
  pages: Record<string, SitePage> = {},
): Promise<Opened> {
  const launched = await launch(feeds, { ...pageFor(site), ...pages });
  const page = await launched.context.newPage();
  const pageConsole = recordConsole(page);
  await page.goto(site.url);
  return { launched, page, box: page.locator(site.box), pageConsole };
}

export async function typeDraft({ page, box }: Opened, lines: string[]): Promise<void> {
  await box.click();
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Shift+Enter");
    await page.keyboard.type(line);
  }
}

// Drafts without the tab id, which changes from run to run.
export async function drafts(worker: Worker) {
  const stored = await worker.evaluate(() =>
    chrome.storage.session.get<Record<string, { text: string }>>(null),
  );
  return Object.entries(stored).map(([key, { text }]) => ({ key: key.replace(/:\d+$/, ""), text }));
}

export function toast(page: Page, title = "Restore your unsent prompt?"): Locator {
  return page.getByRole("region", { name: title });
}

export async function boxText(box: Locator): Promise<string> {
  return box.evaluate((element: HTMLElement) =>
    element instanceof HTMLTextAreaElement
      ? element.value
      : element.innerText.replace(/\n+/g, "\n").trim(),
  );
}

export async function cursorAtEnd(box: Locator): Promise<boolean> {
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

export async function send(page: Page, site: SiteCase, text: string): Promise<void> {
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

export function expectClean({ launched, pageConsole }: Opened, ...others: string[][]): void {
  for (const messages of [pageConsole, ...others]) {
    expect(messages.filter((text) => text.includes("line"))).toEqual([]);
    expect(messages.filter((text) => /error/i.test(text))).toEqual([]);
  }
  expect(launched.consoleErrors).toEqual([]);
  expect(launched.otherRequests).toEqual([]);
}
