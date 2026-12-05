// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { Draft } from "@/rescue/draft";
import { RestoreToast, TOAST_TIMEOUT } from "@/rescue/RestoreToast";
import { showRestoreToast } from "@/rescue/toast";
import { getMessage } from "../helpers/messages";

const draft: Draft = { text: "x".repeat(1243), savedAt: 0, dismissed: false };

function renderToast() {
  const onRestore = vi.fn();
  const onDismiss = vi.fn();
  render(<RestoreToast draft={draft} now={120_000} onRestore={onRestore} onDismiss={onDismiss} />);
  return { onRestore, onDismiss, toast: screen.getByRole("region") };
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("RestoreToast", () => {
  it("says how long the draft is and when it was saved, never what it says", () => {
    const { toast } = renderToast();
    expect(screen.getByRole("heading", { name: "Restore your unsent prompt?" })).toBeTruthy();
    expect(screen.getByText("1,243 characters, saved 2 min ago")).toBeTruthy();
    expect(toast.textContent).not.toContain("xxx");
  });

  it("restores or dismisses on click", () => {
    const { onRestore, onDismiss } = renderToast();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(onRestore).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("dismisses itself after 8 seconds", () => {
    const { onDismiss } = renderToast();
    vi.advanceTimersByTime(TOAST_TIMEOUT - 1);
    expect(onDismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it.each([
    ["the pointer", "mouseEnter", "mouseLeave"],
    ["the focus", "focusIn", "focusOut"],
  ] as const)("waits while %s is on it", (_, enter, leave) => {
    const { onDismiss, toast } = renderToast();
    fireEvent[enter](toast);
    vi.advanceTimersByTime(TOAST_TIMEOUT * 2);
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent[leave](toast);
    vi.advanceTimersByTime(TOAST_TIMEOUT);
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("showRestoreToast", () => {
  function show() {
    const actions = { onRestore: vi.fn(), onDismiss: vi.fn() };
    showRestoreToast(draft, 0, actions);
    const host = document.querySelector("algol-restore");
    const button = (name: string) =>
      [...(host?.shadowRoot?.querySelectorAll("button") ?? [])].find((b) => b.textContent === name);
    return { actions, host, button };
  }

  it("shows the toast with its styles inside a shadow root", () => {
    const { host } = show();
    expect(host?.shadowRoot?.querySelector("style")).not.toBeNull();
    expect(host?.shadowRoot?.textContent).toContain("Restore your unsent prompt?");
  });

  it.each([
    ["Restore", "onRestore"],
    ["Dismiss", "onDismiss"],
  ] as const)("removes the toast, then runs the action, on %s", (name, action) => {
    const { actions, button } = show();
    button(name)?.click();
    expect(document.querySelector("algol-restore")).toBeNull();
    expect(actions[action]).toHaveBeenCalledOnce();
  });
});
