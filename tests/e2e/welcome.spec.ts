import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import { launch, okFeeds } from "./extension";

declare const chrome: typeof browser;

function welcomePages(context: BrowserContext): Page[] {
  return context.pages().filter((page) => page.url().endsWith("/welcome.html"));
}

test("the welcome page opens on install, and not when the browser starts again", async () => {
  const profile = mkdtempSync(join(tmpdir(), "algol-profile-"));
  const launched = await launch(okFeeds(), {}, profile);
  await expect.poll(() => welcomePages(launched.context).length).toBe(1);
  const [welcome] = welcomePages(launched.context);
  if (welcome === undefined) throw new Error("No welcome page");
  await expect(welcome.getByRole("heading", { name: "Algol is ready" })).toBeVisible();
  await expect(welcome.locator(".order li")).toHaveText(["Claude", "ChatGPT", "Gemini"]);
  await expect(welcome.locator("kbd")).toHaveText(["Alt", "Shift", "S"]);

  await welcome.setViewportSize({ width: 1280, height: 900 });
  for (const scheme of ["light", "dark"] as const) {
    await welcome.emulateMedia({ colorScheme: scheme });
    await welcome.screenshot({
      path: test.info().outputPath(`welcome-desktop-${scheme}.png`),
      fullPage: true,
    });
  }
  await welcome.setViewportSize({ width: 360, height: 800 });
  expect(await welcome.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    360,
  );
  await welcome.emulateMedia({ colorScheme: "light" });
  await welcome.screenshot({
    path: test.info().outputPath("welcome-360-light.png"),
    fullPage: true,
  });

  const opened = launched.context.waitForEvent("page");
  await welcome.getByRole("button", { name: "Open Settings" }).click();
  const settings = await opened;
  await expect(settings).toHaveURL(/\/options\.html$/);

  await launched.context.close();

  // Playwright cannot reload an extension it loaded (chrome.runtime.reload() leaves it
  // disabled), so a restart with the same profile stands in: Algol is already installed.
  const restarted = await launch(okFeeds(), {}, profile);
  await expect
    .poll(() => restarted.worker.evaluate(() => chrome.alarms.get("status-poll")))
    .toBeTruthy();
  await new Promise((resolve) => setTimeout(resolve, 2_000));
  console.log(
    "PAGES",
    restarted.context
      .pages()
      .map((p) => p.url())
      .join(" "),
  );
  expect(welcomePages(restarted.context)).toEqual([]);
  await restarted.context.close();
});
