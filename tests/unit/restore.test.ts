// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { BOX_SETTLE, BOX_TIMEOUT } from "@/rescue/page";
import { offerRestore } from "@/rescue/restore";
import { claude } from "@/sites/claude";
import { insertText } from "@/ui/edit";
import { getMessage } from "../helpers/messages";

vi.mock("@/ui/edit", () => ({ insertText: vi.fn(), copyText: vi.fn() }));

const draft = { text: "line one\nline two", savedAt: 0 };

function addBox(text = ""): HTMLElement {
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.testid = "chat-input";
  box.textContent = text;
  document.body.append(box);
  return box;
}

async function offer(onDismiss = vi.fn()) {
  const offered = offerRestore(
    claude,
    document.body,
    draft,
    new AbortController().signal,
    onDismiss,
    () => 120_000,
  );
  await vi.advanceTimersByTimeAsync(BOX_TIMEOUT);
  return offered;
}

const toastText = () => document.querySelector("algol-toast")?.shadowRoot?.textContent ?? "";
const button = (name: string) =>
  [...(document.querySelector("algol-toast")?.shadowRoot?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent === name,
  );

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
  vi.useFakeTimers();
  vi.mocked(insertText).mockClear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("offerRestore", () => {
  it("offers the draft by its length and age, never its text", async () => {
    addBox();
    expect(await offer()).toBeTypeOf("function");
    expect(toastText()).toContain("Restore your unsent prompt?");
    expect(toastText()).toContain("17 characters, saved 2 min ago");
    expect(toastText()).not.toContain("line one");
  });

  it("puts the draft back into the prompt box on Restore", async () => {
    const box = addBox();
    await offer();
    button("Restore")?.click();
    expect(insertText).toHaveBeenCalledWith(box, draft.text);
  });

  it("does nothing on Restore when the prompt box is gone", async () => {
    const box = addBox();
    await offer();
    box.remove();
    button("Restore")?.click();
    expect(insertText).not.toHaveBeenCalled();
  });

  it("runs the dismiss handler on Dismiss", async () => {
    addBox();
    const onDismiss = vi.fn();
    await offer(onDismiss);
    button("Dismiss")?.click();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("offers nothing when the box already holds the draft", async () => {
    addBox("line one line two");
    expect(await offer()).toBeUndefined();
    expect(document.querySelector("algol-toast")).toBeNull();
  });

  it("offers nothing when the page has no prompt box", async () => {
    expect(await offer()).toBeUndefined();
  });

  it("waits for the box to settle first", async () => {
    addBox();
    void offerRestore(claude, document.body, draft, new AbortController().signal, vi.fn(), () => 0);
    await vi.advanceTimersByTimeAsync(BOX_SETTLE - 1);
    expect(document.querySelector("algol-toast")).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelector("algol-toast")).not.toBeNull();
  });
});
