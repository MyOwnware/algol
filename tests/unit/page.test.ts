// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { readBox, waitForPromptBox } from "@/rescue/page";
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

describe("waitForPromptBox", () => {
  function promptBox(): HTMLElement {
    const element = box("<p></p>");
    element.dataset.testid = "chat-input";
    return element;
  }

  it("finds a prompt box that is already there", async () => {
    const element = promptBox();
    document.body.append(element);
    await expect(waitForPromptBox(claude, new AbortController().signal, 1000)).resolves.toBe(
      element,
    );
  });

  it("waits for a prompt box that the site renders later", async () => {
    const found = waitForPromptBox(claude, new AbortController().signal, 1000);
    const element = promptBox();
    document.body.append(document.createElement("p"));
    document.body.append(element);
    await expect(found).resolves.toBe(element);
  });

  it("gives up after the timeout", async () => {
    vi.useFakeTimers();
    const found = waitForPromptBox(claude, new AbortController().signal, 1000);
    vi.advanceTimersByTime(1000);
    await expect(found).resolves.toBeUndefined();
  });

  it("gives up when the content script stops", async () => {
    const controller = new AbortController();
    const found = waitForPromptBox(claude, controller.signal, 1000);
    controller.abort();
    await expect(found).resolves.toBeUndefined();
  });
});
