import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { answerDraft } from "@/rescue/answer";
import { deleteTabDrafts } from "@/rescue/store";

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
      "draft:chatgpt:7": { text: "hello", savedAt: 1000, dismissed: false },
    });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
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

  it("marks a dismissed draft, and a new save offers it again", async () => {
    await answerDraft({ type: "saveDraft", text: "hello" }, CHATGPT, 1000);
    await answerDraft({ type: "dismissDraft" }, CHATGPT, 2000);
    expect(await answerDraft({ type: "getDraft" }, CHATGPT, 2000)).toMatchObject({
      dismissed: true,
    });
    await answerDraft({ type: "saveDraft", text: "hello again" }, CHATGPT, 3000);
    expect(await answerDraft({ type: "getDraft" }, CHATGPT, 3000)).toMatchObject({
      dismissed: false,
    });
  });

  it("keeps a draft dismissed when the same text is saved again, as when a site puts it back", async () => {
    await answerDraft({ type: "saveDraft", text: "line one\nline two" }, CHATGPT, 1000);
    await answerDraft({ type: "dismissDraft" }, CHATGPT, 2000);
    await answerDraft({ type: "saveDraft", text: "line one\n\nline two " }, CHATGPT, 3000);
    expect(await answerDraft({ type: "getDraft" }, CHATGPT, 3000)).toMatchObject({
      dismissed: true,
    });
  });

  it("does nothing when there is no draft to dismiss", async () => {
    await answerDraft({ type: "dismissDraft" }, CHATGPT, 2000);
    expect(await session()).toEqual({});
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
