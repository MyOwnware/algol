import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { answerDraft } from "@/rescue/answer";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { deleteAllDrafts, deleteTabDrafts } from "@/rescue/store";

const CHATGPT = { url: "https://chatgpt.com/c/1", tab: { id: 7 } };
const CLAUDE = { url: "https://claude.ai/new", tab: { id: 7 } };

beforeEach(() => {
  fakeBrowser.reset();
});

async function session(): Promise<Record<string, unknown>> {
  return fakeBrowser.storage.session.get(null);
}

describe("answerDraft", () => {
  it("saves a draft per service and tab, in session storage only", async () => {
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    expect(await session()).toEqual({
      "draft:chatgpt:7": { text: "hello", savedAt: 1000 },
    });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });

  it("saves nothing while prompt rescue is off", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, rescue: false });
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    expect(await session()).toEqual({});
  });

  it("deletes every draft, and nothing else in session storage", async () => {
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    await answerDraft({ type: "saveDraft", text: "hi" }, { ...CLAUDE, tab: { id: 9 } }, 1000);
    await fakeBrowser.storage.session.set({ "transfer:3": { text: "moved" } });
    await deleteAllDrafts();
    expect(await session()).toEqual({ "transfer:3": { text: "moved" } });
  });

  it("caps a long draft at 100,000 characters without an error", async () => {
    await answerDraft({ type: "saveDraft", text: "a".repeat(100_001) }, CHATGPT, 1000);
    const draft = await answerDraft({ type: "getDraft" }, CHATGPT, 2000);
    expect(draft?.text).toHaveLength(100_000);
  });

  it("returns the draft of the sender's own site and tab only", async () => {
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    expect(await answerDraft({ type: "getDraft" }, CHATGPT, 2000)).toMatchObject({
      text: "hello",
    });
    expect(await answerDraft({ type: "getDraft" }, CLAUDE, 2000)).toBeUndefined();
    const otherTab = { ...CHATGPT, tab: { id: 8 } };
    expect(await answerDraft({ type: "getDraft" }, otherTab, 2000)).toBeUndefined();
  });

  it("deletes the draft of a sent prompt", async () => {
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    await answerDraft({ type: "saveDraft", text: "other" }, CLAUDE, 1000);
    await answerDraft({ type: "deleteDraft" }, CHATGPT, 2000);
    expect(Object.keys(await session())).toEqual(["draft:claude:7"]);
  });

  it.each([
    ["a page of another site", { url: "https://example.com/", tab: { id: 7 } }],
    ["a sender without a tab", { url: "https://chatgpt.com/" }],
    ["an extension page", { url: "chrome-extension://abc/popup.html" }],
  ])("ignores %s", async (_, sender) => {
    expect(await answerDraft({ type: "saveDraft", text: "x" }, sender, 1000)).toBeUndefined();
    expect(await session()).toEqual({});
  });
});

it("deletes every draft of a closed tab and keeps the others", async () => {
  await answerDraft({ type: "saveDraft", text: "a" }, CHATGPT, 1000);
  await answerDraft({ type: "saveDraft", text: "b" }, CLAUDE, 1000);
  await answerDraft({ type: "saveDraft", text: "c" }, { ...CLAUDE, tab: { id: 9 } }, 1000);
  await deleteTabDrafts(7);
  expect(Object.keys(await session())).toEqual(["draft:claude:9"]);
});
