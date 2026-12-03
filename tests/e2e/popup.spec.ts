import { expect, test, type Page } from "@playwright/test";
import { claudeDownFeeds, launch, okFeeds, type Launched } from "./extension";
import type { browser } from "wxt/browser";

declare const chrome: typeof browser;

interface Popup {
  page: Page;
  pageErrors: string[];
}

// An empty cache is stale, so opening the popup asks the background for the first poll.
async function openPopup({ context, worker }: Launched, init?: () => void): Promise<Popup> {
  const page = await context.newPage();
  if (init) await page.addInitScript(init);
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  return { page, pageErrors };
}

function expectClean(launched: Launched, popup: Popup): void {
  expect(popup.pageErrors).toEqual([]);
  expect(launched.consoleErrors).toEqual([]);
  expect(launched.otherRequests).toEqual([]);
}

test("all feeds ok: the popup says every pinned AI works", async () => {
  const launched = await launch(okFeeds());
  const popup = await openPopup(launched);
  const { page } = popup;
  await expect(page.getByText("All pinned AIs are working")).toBeVisible();
  await expect(page.getByText("Checked just now")).toBeVisible();
  await expect(page.getByRole("link", { name: "Claude Working" })).toHaveAttribute(
    "href",
    "https://claude.ai/",
  );
  await expect(page.getByRole("link", { name: "Grok No feed" })).toBeVisible();
  await page.locator("body").screenshot({ path: test.info().outputPath("popup-light.png") });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("body").screenshot({ path: test.info().outputPath("popup-dark.png") });
  expectClean(launched, popup);
  await launched.context.close();
});

test("claude.ai component has a major outage: the popup says Claude is down", async () => {
  const launched = await launch(claudeDownFeeds());
  const popup = await openPopup(launched);
  const { page } = popup;
  await expect(page.getByText("Claude is down")).toBeVisible();
  await expect(page.getByRole("link", { name: "Claude Down" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Official status page/ })).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  await page.locator("body").screenshot({ path: test.info().outputPath("popup-outage-light.png") });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("body").screenshot({ path: test.info().outputPath("popup-outage-dark.png") });
  expectClean(launched, popup);
  await launched.context.close();
});

test("refresh button polls the feeds again", async () => {
  const launched = await launch(okFeeds());
  const popup = await openPopup(launched);
  const refresh = popup.page.getByRole("button", { name: "Refresh now" });
  await expect(popup.page.getByText("All pinned AIs are working")).toBeVisible();
  await expect(refresh).toBeEnabled();
  expect(launched.feedHits["status.claude.com"]).toBe(1);
  await refresh.click();
  await expect.poll(() => launched.feedHits["status.claude.com"]).toBe(2);
  await expect(refresh).toBeEnabled();
  expectClean(launched, popup);
  await launched.context.close();
});

test("a refresh the background does not answer keeps the last status", async () => {
  const launched = await launch(okFeeds());
  const first = await openPopup(launched);
  await expect(first.page.getByText("All pinned AIs are working")).toBeVisible();
  await first.page.close();
  // Chrome rejects with this error when no listener in the extension answers.
  const popup = await openPopup(launched, () => {
    Object.defineProperty(chrome.runtime, "sendMessage", {
      value: () =>
        Promise.reject(new Error("Could not establish connection. Receiving end does not exist.")),
    });
  });
  const refresh = popup.page.getByRole("button", { name: "Refresh now" });
  await refresh.click();
  await expect(popup.page.getByText("Couldn't refresh. Showing last known status.")).toBeVisible();
  await expect(popup.page.getByText("All pinned AIs are working")).toBeVisible();
  await expect(refresh).toBeEnabled();
  expect(launched.feedHits["status.claude.com"]).toBe(1);
  expectClean(launched, popup);
  await launched.context.close();
});
