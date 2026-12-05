import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { PromptReply } from "@/core/messages";
import { settingsItem } from "@/core/settings";
import { saveDraft } from "@/rescue/store";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import {
  SWITCH_COMMAND,
  answerSwitch,
  switchPrompt,
  tabForCommand,
  type SwitchActions,
} from "@/switch/switch";
import { TRANSFER_LIFETIME, saveTransfer } from "@/switch/transfer";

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
    openTab: vi.fn<SwitchActions["openTab"]>(() => Promise.resolve(NEW_TAB)),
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

describe("switchPrompt", () => {
  it("opens the target's new chat next to the source and hands it the prompt", async () => {
    const actions = actionsWith({ service: "claude", text: "line one\nline two" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.openTab).toHaveBeenCalledWith("https://chatgpt.com/", 5);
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

  it("follows the user's pinned order", async () => {
    await settingsItem.setValue({ refreshMinutes: 5, pinned: ["gemini", "claude", "chatgpt"] });
    const actions = actionsWith({ service: "claude", text: "hello" });
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.openTab).toHaveBeenCalledWith("https://gemini.google.com/app", 5);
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
    expect(actions.openTab).not.toHaveBeenCalled();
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
    expect(actions.openTab).not.toHaveBeenCalled();
  });

  it("does nothing on a tab that is not a supported chat page", async () => {
    const actions = actionsWith(undefined);
    await switchPrompt(SOURCE, actions, NOW);
    expect(actions.openTab).not.toHaveBeenCalled();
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
    expect(actions.openTab).toHaveBeenCalledWith("https://chatgpt.com/", 5);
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
