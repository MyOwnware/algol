// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_DRAFT_LENGTH } from "@/rescue/draft";
import {
  SAVE_DELAY,
  SENT_CHECK_DELAY,
  inOrder,
  watchDrafts,
  type DraftWatcher,
} from "@/rescue/watch";
import { claude } from "@/sites/claude";

let send: ReturnType<typeof vi.fn<(message: unknown) => Promise<void>>>;
let onBoxInput: ReturnType<typeof vi.fn<() => void>>;
let onSent: ReturnType<typeof vi.fn<() => void>>;
let watcher: DraftWatcher;
let box: HTMLElement;

function type(text: string, target: EventTarget = box): void {
  box.textContent = text;
  watcher.onInput({ target } as unknown as Event);
}

function showSentMessage(text: string): void {
  const message = document.createElement("div");
  message.dataset.testid = "user-message";
  message.textContent = text;
  document.body.append(message);
  watcher.onMutation();
}

beforeEach(() => {
  vi.useFakeTimers();
  send = vi.fn(() => Promise.resolve());
  onBoxInput = vi.fn();
  onSent = vi.fn();
  watcher = watchDrafts(claude, send, onBoxInput, onSent);
  box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.testid = "chat-input";
  document.body.append(box);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("saving", () => {
  it("saves the prompt once typing pauses", () => {
    type("he");
    vi.advanceTimersByTime(SAVE_DELAY - 1);
    type("hello");
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "saveDraft", text: "hello" }]]);
  });

  it("keeps the draft when the box empties, as it does on send", () => {
    type("hello");
    vi.advanceTimersByTime(SAVE_DELAY);
    type("");
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "saveDraft", text: "hello" }]]);
  });

  it("caps a long draft at 100,000 characters", () => {
    type("a".repeat(MAX_DRAFT_LENGTH + 5));
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(send.mock.calls[0]?.[0]).toEqual({
      type: "saveDraft",
      text: "a".repeat(MAX_DRAFT_LENGTH),
    });
  });

  it("ignores input outside the prompt box", () => {
    const other = document.createElement("input");
    type("hello", other);
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(send).not.toHaveBeenCalled();
    expect(onBoxInput).not.toHaveBeenCalled();
  });

  it("reports every input in the prompt box, even one that empties it", () => {
    type("h");
    type("");
    expect(onBoxInput).toHaveBeenCalledTimes(2);
  });
});

describe("deleting", () => {
  it("deletes the draft once the site shows it as a sent message", () => {
    type("hello world");
    vi.advanceTimersByTime(SAVE_DELAY);
    showSentMessage("hello world");
    expect(onSent).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).toHaveBeenLastCalledWith({ type: "deleteDraft" });
    expect(onSent).toHaveBeenCalledOnce();
  });

  it("saves, then deletes, a prompt sent before typing paused", () => {
    type("hello world");
    type("");
    showSentMessage("hello world");
    vi.advanceTimersByTime(Math.max(SAVE_DELAY, SENT_CHECK_DELAY));
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(send.mock.calls).toEqual([
      [{ type: "saveDraft", text: "hello world" }],
      [{ type: "deleteDraft" }],
    ]);
  });

  it("deletes a draft remembered from an earlier page load", () => {
    watcher.remember("from before");
    showSentMessage("from before");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "deleteDraft" }]]);
  });

  it("keeps the draft while the last sent message is a different one", () => {
    type("hello world");
    vi.advanceTimersByTime(SAVE_DELAY);
    showSentMessage("an older message");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).not.toHaveBeenCalledWith({ type: "deleteDraft" });
  });

  it("checks once per burst of page changes", () => {
    type("hello world");
    vi.advanceTimersByTime(SAVE_DELAY);
    watcher.onMutation();
    watcher.onMutation();
    showSentMessage("hello world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(
      send.mock.calls.filter(([m]) => (m as { type: string }).type === "deleteDraft"),
    ).toHaveLength(1);
  });

  it("does not check the page while there is no draft", () => {
    showSentMessage("hello world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does nothing on a page without sent messages", () => {
    type("hello world");
    vi.advanceTimersByTime(SAVE_DELAY);
    watcher.onMutation();
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "saveDraft", text: "hello world" }]]);
  });
});

describe("deleting when no user-message selector matches", () => {
  function showInConversation(text: string, where: HTMLElement = document.body): void {
    const reply = document.createElement("div");
    reply.textContent = text;
    where.append(reply);
    watcher.onMutation();
  }

  beforeEach(() => {
    type("hello world");
    vi.advanceTimersByTime(SAVE_DELAY);
    send.mockClear();
  });

  it("deletes the draft once the box is empty and the text is in the conversation", () => {
    box.textContent = "";
    showInConversation("You: hello   world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "deleteDraft" }]]);
  });

  it("keeps the draft while the box still holds text", () => {
    showInConversation("hello world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the draft while the text is not in the conversation", () => {
    box.textContent = "";
    showInConversation("something else");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).not.toHaveBeenCalled();
  });

  it("searches the whole page on Claude, whose <main> holds no conversation", () => {
    document.body.append(document.createElement("main"));
    box.textContent = "";
    showInConversation("hello world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send.mock.calls).toEqual([[{ type: "deleteDraft" }]]);
  });

  it("keeps the draft while the prompt box is missing", () => {
    box.remove();
    showInConversation("hello world");
    vi.advanceTimersByTime(SENT_CHECK_DELAY);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("inOrder", () => {
  it("starts each message only after the one before it has finished", async () => {
    vi.useRealTimers();
    const log: string[] = [];
    const slow = (name: string, ms: number) =>
      new Promise<void>((resolve) =>
        setTimeout(() => {
          log.push(name);
          resolve();
        }, ms),
      );
    const post = inOrder((message: { name: string; ms: number }) => slow(message.name, message.ms));
    await Promise.all([post({ name: "save", ms: 20 }), post({ name: "delete", ms: 0 })]);
    expect(log).toEqual(["save", "delete"]);
  });

  it("reports a failed message and still sends the next one", async () => {
    const post = inOrder((message: string) =>
      message === "bad" ? Promise.reject(new Error("failed")) : Promise.resolve(),
    );
    await expect(post("bad")).rejects.toThrow("failed");
    await expect(post("good")).resolves.toBeUndefined();
  });
});
