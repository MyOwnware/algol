import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { storage } from "wxt/utils/storage";
import type { PromptReply } from "@/core/messages";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { saveDraft } from "@/rescue/store";
import { pageSignalsItem } from "@/signals/store";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import {
  SWITCH_COMMAND,
  answerPopup,
  answerSwitch,
  promptOf,
  switchPrompt,
  tabForCommand,
  type SwitchActions,
} from "@/switch/switch";
import { TRANSFER_LIFETIME, claimTransfer, saveTransfer } from "@/switch/transfer";

const NOW = 50_000;
const SOURCE = { id: 3, index: 4 };
const NEW_TAB = 9;

function entry(status: "ok" | "degraded" | "down") {
  return { status, fetchedAt: 0, failures: 0 };
}

const CLAUDE_DOWN: StatusCache = {
  claude: entry("down"),
  chatgpt: entry("ok"),
  gemini: entry("ok"),
};

function actionsWith(prompt: PromptReply | undefined) {
  return {
    readPrompt: vi.fn<SwitchActions["readPrompt"]>(() => Promise.resolve(prompt)),
    openBlankTab: vi.fn<SwitchActions["openBlankTab"]>(() => Promise.resolve(NEW_TAB)),
    loadTab: vi.fn<SwitchActions["loadTab"]>(() => Promise.resolve()),
    notify: vi.fn<SwitchActions["notify"]>(() => Promise.resolve()),
    expireTransfer: vi.fn<SwitchActions["expireTransfer"]>(() => Promise.resolve()),
  } satisfies SwitchActions;
}

async function session() {
  return fakeBrowser.storage.session.get(null);
}

beforeEach(async () => {
  fakeBrowser.reset();
  await statusCacheItem.setValue(CLAUDE_DOWN);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("switchPrompt", () => {
  it("opens the target's new chat next to the source and hands it the prompt", async () => {
    const actions = actionsWith({ service: "claude", text: "line one\nline two" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.openBlankTab).toHaveBeenCalledWith(5);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://chatgpt.com/");
    expect(await session()).toEqual({
      [`transfer:${String(NEW_TAB)}`]: {
        text: "line one\nline two",
        from: "claude",
        createdAt: NOW,
      },
    });
    expect(actions.expireTransfer).toHaveBeenCalledWith(NEW_TAB, NOW + TRANSFER_LIFETIME);
    expect(actions.notify).not.toHaveBeenCalled();
  });

  it("saves the transfer before the target page loads, however slow the save is", async () => {
    const setItem = storage.setItem.bind(storage);
    vi.spyOn(storage, "setItem").mockImplementation(async (key, value) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      await setItem(key, value);
    });
    const claimed: unknown[] = [];
    const actions = actionsWith({ service: "claude", text: "hello" });
    // The target page's content script claims as soon as the page starts loading.
    const claimOnLoad = async (tabId: number): Promise<void> => {
      claimed.push(await claimTransfer(tabId, NOW));
    };
    actions.loadTab.mockImplementation(claimOnLoad);
    await switchPrompt(SOURCE, actions, NOW);
    expect(claimed).toEqual([{ text: "hello", from: "claude", createdAt: NOW }]);
  });

  it("follows the user's pinned order", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["gemini", "claude", "chatgpt"] });
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://gemini.google.com/app");
  });

  it("skips an AI whose limit the user has reached", async () => {
    await pageSignalsItem.setValue({ chatgpt: { limit: { seenAt: NOW } } });
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://gemini.google.com/app");
  });

  it("prefers a working AI to one whose page showed an error", async () => {
    await pageSignalsItem.setValue({ chatgpt: { error: { seenAt: NOW } } });
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://gemini.google.com/app");
  });

  it("moves the saved draft when the prompt box is empty", async () => {
    await saveDraft("claude", SOURCE.id, "from the draft", 1000);
    const actions = actionsWith({ service: "claude", text: " \n" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(await session()).toMatchObject({ "transfer:9": { text: "from the draft" } });
  });

  it("caps a long prompt at 100,000 characters", async () => {
    const actions = actionsWith({ service: "claude", text: "a".repeat(100_005) });
    await switchPrompt(SOURCE, actions, NOW);
    const stored = (await session())["transfer:9"] as { text: string };
    expect(stored.text).toHaveLength(100_000);
  });

  it("says there is nothing to move when the box and the draft are empty", async () => {
    const actions = actionsWith({ service: "claude", text: "" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.notify).toHaveBeenCalledWith(SOURCE.id, "nothingToMove");
    expect(actions.openBlankTab).not.toHaveBeenCalled();
  });

  it("says so when no other AI works", async () => {
    await statusCacheItem.setValue({
      claude: entry("down"),
      chatgpt: entry("down"),
      gemini: entry("down"),
    });
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.notify).toHaveBeenCalledWith(SOURCE.id, "noTarget");
    expect(actions.openBlankTab).not.toHaveBeenCalled();
  });

  it("does nothing on a tab that is not a supported chat page", async () => {
    const actions = actionsWith(undefined);
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.openBlankTab).not.toHaveBeenCalled();
    expect(actions.notify).not.toHaveBeenCalled();
  });
});

describe("tabForCommand", () => {
  it("switches from the tab the shortcut was pressed in", () => {
    expect(tabForCommand(SWITCH_COMMAND, { id: 3, index: 4 })).toEqual({ id: 3, index: 4 });
  });

  it.each([
    ["another command", "other", { id: 3, index: 4 }],
    ["no tab", SWITCH_COMMAND, undefined],
    ["a tab without an id", SWITCH_COMMAND, { index: 4 }],
  ])("ignores %s", (_, command, tab) => {
    expect(tabForCommand(command, tab)).toBeUndefined();
  });
});

describe("answerSwitch", () => {
  const CLAUDE = { url: "https://claude.ai/chat/1", tab: { id: 3, index: 4 } };

  it("starts a switch from a chat page", async () => {
    const actions = actionsWith({ service: "claude", text: "hello" });
    await answerSwitch({ type: "switch" }, CLAUDE, actions, NOW);
    expect(actions.readPrompt).toHaveBeenCalledWith(3);
    expect(actions.openBlankTab).toHaveBeenCalledWith(5);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://chatgpt.com/");
  });

  it("lets a tab claim only its own transfer", async () => {
    const transfer = { text: "hello", from: "claude" as const, createdAt: NOW };
    await saveTransfer(3, transfer);
    const other = { url: "https://chatgpt.com/", tab: { id: 8, index: 0 } };
    expect(
      await answerSwitch({ type: "claimTransfer" }, other, actionsWith(undefined), NOW),
    ).toBeUndefined();
    expect(
      await answerSwitch({ type: "claimTransfer" }, CLAUDE, actionsWith(undefined), NOW),
    ).toEqual(transfer);
  });

  it.each([
    ["another site", { url: "https://example.com/", tab: { id: 3, index: 0 } }],
    ["a sender without a tab", { url: "https://claude.ai/" }],
  ])("ignores %s", async (_, sender) => {
    await saveTransfer(3, { text: "hello", from: "claude", createdAt: NOW });
    const actions = actionsWith({ service: "claude", text: "hello" });
    expect(await answerSwitch({ type: "claimTransfer" }, sender, actions, NOW)).toBeUndefined();
    await answerSwitch({ type: "switch" }, sender, actions, NOW);
    expect(actions.readPrompt).not.toHaveBeenCalled();
    expect(Object.keys(await session())).toEqual(["transfer:3"]);
  });
});

describe("switchPrompt to a chosen target", () => {
  it("moves the prompt to the chosen AI even when it is not the best one", async () => {
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW, "gemini");
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://gemini.google.com/app");
  });

  it.each([
    ["is down", "gemini", { claude: entry("ok"), chatgpt: entry("ok"), gemini: entry("down") }],
    ["is the source", "claude", CLAUDE_DOWN],
  ] as const)("says there is no target when the chosen AI %s", async (_, chosen, cache) => {
    await statusCacheItem.setValue(cache);
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW, chosen);
    expect(actions.notify).toHaveBeenCalledWith(SOURCE.id, "noTarget");
    expect(actions.openBlankTab).not.toHaveBeenCalled();
  });
});

describe("promptOf", () => {
  it("is the box text, else the tab's draft, capped like a draft", async () => {
    expect(await promptOf(3, actionsWith({ service: "claude", text: "box" }))).toEqual({
      service: "claude",
      text: "box",
    });
    await saveDraft("claude", 3, "draft", 0);
    expect(await promptOf(3, actionsWith({ service: "claude", text: "" }))).toEqual({
      service: "claude",
      text: "draft",
    });
    const long = await promptOf(3, actionsWith({ service: "claude", text: "a".repeat(100_001) }));
    expect(long?.text).toHaveLength(100_000);
  });

  it("is undefined for a tab that is not a supported chat page", async () => {
    expect(await promptOf(3, actionsWith(undefined))).toBeUndefined();
  });
});

describe("answerPopup", () => {
  const EXTENSION = "chrome-extension://algol/";
  const POPUP = { url: `${EXTENSION}popup.html` };

  it("reads the prompt of a tab for the popup", async () => {
    const actions = actionsWith({ service: "claude", text: "hello" });
    const reply = await answerPopup({ type: "readTab", tabId: 3 }, POPUP, EXTENSION, actions, NOW);
    expect(reply).toEqual({ service: "claude", text: "hello" });
    expect(actions.readPrompt).toHaveBeenCalledWith(3);
  });

  it("moves the prompt of the given tab to the chosen AI", async () => {
    const actions = actionsWith({ service: "claude", text: "hello" });
    const message = { type: "switchTab", tabId: 3, index: 4, target: "gemini" } as const;
    expect(await answerPopup(message, POPUP, EXTENSION, actions, NOW)).toBeUndefined();
    expect(actions.openBlankTab).toHaveBeenCalledWith(5);
    expect(actions.loadTab).toHaveBeenCalledWith(NEW_TAB, "https://gemini.google.com/app");
  });

  it.each([
    ["a content script", { url: "https://claude.ai/new", tab: { id: 8, index: 0 } }],
    ["a content script on an extension URL", { url: `${EXTENSION}x.html`, tab: { id: 8 } }],
    ["another extension's page", { url: "chrome-extension://other/popup.html" }],
    ["a sender without a URL", {}],
  ])("ignores %s", async (_, sender) => {
    const actions = actionsWith({ service: "claude", text: "hello" });
    expect(
      await answerPopup({ type: "readTab", tabId: 3 }, sender, EXTENSION, actions, NOW),
    ).toBeUndefined();
    const message = { type: "switchTab", tabId: 3, index: 4, target: "gemini" } as const;
    await answerPopup(message, sender, EXTENSION, actions, NOW);
    expect(actions.readPrompt).not.toHaveBeenCalled();
  });
});
