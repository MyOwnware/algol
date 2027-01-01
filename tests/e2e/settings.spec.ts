import { expect, test, type Page, type Worker } from "@playwright/test";
import type { browser } from "wxt/browser";
import { drafts, open, pageFor, siteCase, typeDraft } from "./chat";
import { downFeeds, launch, okFeeds, pollNow } from "./extension";

declare const chrome: typeof browser;

const claude = siteCase("Claude");

async function extensionPage(worker: Worker, page: Page, path: string): Promise<Page> {
  const opened = await page.context().newPage();
  await opened.goto(`chrome-extension://${new URL(worker.url()).host}/${path}`);
  return opened;
}

async function stored(worker: Worker, key: string): Promise<unknown> {
  return worker.evaluate(async (name) => (await chrome.storage.local.get(name))[name], key);
}

async function alarmMinutes(worker: Worker): Promise<number | undefined> {
  return worker.evaluate(async () => (await chrome.alarms.get("status-poll"))?.periodInMinutes);
}

test("Gemini moved first in Settings: the popup and the pill follow the new order", async () => {
  const opened = await open(claude, downFeeds(["claude"]), pageFor(siteCase("Gemini")));
  const { launched, page } = opened;
  await pollNow(launched.worker);
  await expect(page.getByRole("button", { name: "Switch to ChatGPT" })).toBeVisible();

  const settings = await extensionPage(launched.worker, page, "options.html");
  await settings.getByRole("button", { name: "Move Gemini up" }).click();
  await settings.getByRole("button", { name: "Move Gemini up" }).click();
  await expect(settings.locator(".service .name").first()).toHaveText("Gemini");

  const popup = await extensionPage(launched.worker, page, "popup.html");
  await expect(popup.locator("a.row").first()).toHaveAccessibleName("Gemini Working");
  await expect(page.getByRole("button", { name: "Switch to Gemini" })).toBeVisible();
  await launched.context.close();
});

test("prompt rescue off: what the user types is not saved, and saved drafts go", async () => {
  const opened = await open(claude);
  const { launched, page } = opened;
  await typeDraft(opened, ["line one"]);
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(1);

  const settings = await extensionPage(launched.worker, page, "options.html");
  await settings.getByRole("checkbox", { name: "Save what I type so I can restore it" }).click();
  await expect.poll(async () => (await drafts(launched.worker)).length).toBe(0);

  await page.bringToFront();
  await typeDraft(opened, ["line two"]);
  await page.waitForTimeout(1_000);
  expect(await drafts(launched.worker)).toEqual([]);
  await launched.context.close();
});

test("Reset everything brings the defaults back", async () => {
  const launched = await launch(okFeeds());
  const page = await launched.context.newPage();
  await pollNow(launched.worker);
  const settings = await extensionPage(launched.worker, page, "options.html");
  await settings.getByRole("combobox", { name: "Check status every" }).selectOption("15");
  await settings.getByRole("checkbox", { name: "Pin Grok" }).click();
  await expect.poll(() => alarmMinutes(launched.worker)).toBe(15);
  await launched.worker.evaluate(() =>
    chrome.storage.local.set({ pageSignals: { claude: { error: { seenAt: Date.now() } } } }),
  );

  await settings.getByRole("button", { name: "Reset everything" }).click();
  await settings.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(settings.getByRole("status")).toHaveText("Everything was reset.");
  await expect.poll(() => alarmMinutes(launched.worker)).toBe(5);
  expect(await stored(launched.worker, "pageSignals")).toBeUndefined();
  expect(await stored(launched.worker, "settings")).toMatchObject({
    refreshMinutes: 5,
    pinned: ["claude", "chatgpt", "gemini"],
    rescue: true,
    detection: true,
  });
  await expect(settings.getByRole("checkbox", { name: "Pin Grok" })).not.toBeChecked();
  await expect(settings.getByRole("combobox", { name: "Check status every" })).toHaveValue("5");
  await launched.context.close();
});

test("the alerts show off while notifications are not allowed", async () => {
  const launched = await launch(okFeeds());
  // A fresh install stores no settings yet: these are the defaults with both alerts on.
  await launched.worker.evaluate(() =>
    chrome.storage.local.set({
      settings: {
        refreshMinutes: 5,
        pinned: ["claude", "chatgpt", "gemini"],
        order: [
          "claude",
          "chatgpt",
          "gemini",
          "perplexity",
          "grok",
          "deepseek",
          "mistral",
          "copilot",
        ],
        rescue: true,
        detection: true,
        limitAlerts: true,
        outageAlerts: true,
      },
    }),
  );
  const page = await launched.context.newPage();
  const settings = await extensionPage(launched.worker, page, "options.html");
  const alerts = settings.getByRole("region", { name: "Alerts" });
  await expect(
    alerts.getByRole("checkbox", { name: "Tell me when my usage limit resets" }),
  ).not.toBeChecked();
  await expect(
    alerts.getByRole("checkbox", { name: "Tell me when a pinned AI goes down or comes back" }),
  ).not.toBeChecked();
  for (const scheme of ["light", "dark"] as const) {
    await settings.emulateMedia({ colorScheme: scheme });
    await alerts.screenshot({ path: test.info().outputPath(`options-alerts-${scheme}.png`) });
  }
  await launched.context.close();
});

test("the Settings page, light and dark, wide and 360 px", async () => {
  const launched = await launch(okFeeds());
  const page = await launched.context.newPage();
  const settings = await extensionPage(launched.worker, page, "options.html");
  await expect(settings.getByRole("heading", { name: "Settings" })).toBeVisible();
  for (const [width, name] of [
    [1280, "desktop"],
    [360, "360"],
  ] as const) {
    await settings.setViewportSize({ width, height: 900 });
    const pageWidth = await settings.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(width);
    for (const scheme of ["light", "dark"] as const) {
      await settings.emulateMedia({ colorScheme: scheme });
      await settings.screenshot({
        path: test.info().outputPath(`options-${name}-${scheme}.png`),
        fullPage: true,
      });
    }
  }
  await launched.context.close();
});
