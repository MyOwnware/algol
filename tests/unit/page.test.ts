// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conversationText, readBox, waitForSettledBox } from "@/rescue/page";
import { chatgpt } from "@/sites/chatgpt";
import { claude } from "@/sites/claude";

function box(html: string): HTMLElement {
  const element = document.createElement("div");
  element.contentEditable = "true";
  element.innerHTML = html;
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("readBox", () => {
  it("reads a textarea as it is", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "line one\n\nline three";
    expect(readBox(textarea)).toBe("line one\n\nline three");
  });

  it.each([
    [
      "one paragraph per line (ProseMirror, Quill)",
      "<p>one</p><p><br></p><p>three</p>",
      "one\n\nthree",
    ],
    ["an empty editor", '<p><br class="ProseMirror-trailingBreak"></p>', ""],
    ["a hard break inside a paragraph", "<p>one<br>two</p>", "one\ntwo"],
    ["inline formatting", "<p>one <strong>two</strong> three</p>", "one two three"],
    ["text without blocks", "one <em>two</em>", "one two"],
    ["text before a block", "one<div>two</div>", "one\ntwo"],
    ["a list", "<ul><li>one</li><li>two</li></ul>", "one\ntwo"],
    ["code with its own line breaks", "<pre>a\n  b</pre>", "a\n  b"],
    ["whitespace between blocks", "<p>one</p>\n  <p>two</p>\n", "one\ntwo"],
  ])("reads %s", (_, html, text) => {
    expect(readBox(box(html))).toBe(text);
  });
});

describe("waitForSettledBox", () => {
  const SETTLE = 1000;
  const TIMEOUT = 5000;

  function promptBox(): HTMLElement {
    const element = box("<p></p>");
    element.dataset.testid = "chat-input";
    return element;
  }

  function wait(signal = new AbortController().signal) {
    let result: HTMLElement | undefined | "pending" = "pending";
    void waitForSettledBox(claude, signal, SETTLE, TIMEOUT).then((found) => {
      result = found;
    });
    return () => result;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("resolves once the box has not changed for the settle time", async () => {
    const element = promptBox();
    document.body.append(element);
    const result = wait();
    await vi.advanceTimersByTimeAsync(SETTLE - 1);
    expect(result()).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(result()).toBe(element);
  });

  it("waits for a box that the site renders later", async () => {
    const result = wait();
    await vi.advanceTimersByTimeAsync(2 * SETTLE);
    const element = promptBox();
    document.body.append(element);
    await vi.advanceTimersByTimeAsync(SETTLE - 1);
    expect(result()).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(result()).toBe(element);
  });

  it("waits again when the site fills the box after load", async () => {
    const element = promptBox();
    document.body.append(element);
    const result = wait();
    await vi.advanceTimersByTimeAsync(SETTLE - 100);
    element.replaceChildren(Object.assign(document.createElement("p"), { textContent: "a" }));
    await vi.advanceTimersByTimeAsync(SETTLE - 1);
    expect(result()).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(result()).toBe(element);
    expect(readBox(element)).toBe("a");
  });

  it("follows a box that the site replaces", async () => {
    const first = promptBox();
    document.body.append(first);
    const result = wait();
    await vi.advanceTimersByTimeAsync(SETTLE - 100);
    const second = promptBox();
    first.replaceWith(second);
    await vi.advanceTimersByTimeAsync(SETTLE);
    expect(result()).toBe(second);
  });

  it("is not delayed by changes elsewhere on the page", async () => {
    document.body.append(promptBox());
    const result = wait();
    await vi.advanceTimersByTimeAsync(SETTLE - 100);
    document.body.append(document.createElement("p"));
    await vi.advanceTimersByTimeAsync(100);
    expect(result()).not.toBe("pending");
  });

  it("gives up when no box appears before the timeout", async () => {
    const result = wait();
    await vi.advanceTimersByTimeAsync(TIMEOUT);
    expect(result()).toBeUndefined();
  });

  it("gives up when the content script stops", async () => {
    const controller = new AbortController();
    const result = wait(controller.signal);
    controller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(result()).toBeUndefined();
  });
});

describe("conversationText", () => {
  function page(): void {
    const main = document.createElement("main");
    main.textContent = "inside";
    document.body.append("outside ", main);
  }

  it("reads the site's conversation area", () => {
    page();
    expect(conversationText(chatgpt)).toBe("inside");
  });

  it("reads the whole page when the conversation area is not found", () => {
    document.body.append("everything");
    expect(conversationText(chatgpt)).toBe("everything");
  });

  it("reads the whole page for a site without a conversation selector", () => {
    page();
    expect(conversationText(claude)).toBe("outside inside");
  });
});
