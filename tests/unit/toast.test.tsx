// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { Draft } from "@/rescue/draft";
import { RestoreToast } from "@/rescue/RestoreToast";
import { showRestoreToast } from "@/rescue/toast";
import { getMessage } from "../helpers/messages";

const draft: Draft = { text: "x".repeat(1243), savedAt: 0 };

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

  it("stays until the user answers", () => {
    const { onRestore, onDismiss } = renderToast();
    vi.advanceTimersByTime(60_000);
    expect(screen.getByRole("region")).toBeTruthy();
    expect(onRestore).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

describe("showRestoreToast", () => {
  function show() {
    const actions = { onRestore: vi.fn(), onDismiss: vi.fn() };
    const close = showRestoreToast(draft, 0, actions);
    const host = document.querySelector("algol-restore");
    const button = (name: string) =>
      [...(host?.shadowRoot?.querySelectorAll("button") ?? [])].find((b) => b.textContent === name);
    return { actions, host, button, close };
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

  it("closes without running either action when the user starts typing", () => {
    const { actions, close } = show();
    close();
    expect(document.querySelector("algol-restore")).toBeNull();
    expect(actions.onRestore).not.toHaveBeenCalled();
    expect(actions.onDismiss).not.toHaveBeenCalled();
  });
});
