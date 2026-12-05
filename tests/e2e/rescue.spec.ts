import { expect, test } from "@playwright/test";
import {
  DRAFT,
  SITES,
  boxText,
  cursorAtEnd,
  drafts,
  expectClean,
  open,
  send,
  siteCase,
  toast,
  typeDraft,
} from "./chat";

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

const claude = siteCase("Claude");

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
  const site = siteCase("ChatGPT");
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
