// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { App } from "@/welcome/App";
import { shouldWelcome, welcomedItem } from "@/welcome/first-run";
import { PRIVACY_URL, Welcome } from "@/welcome/Welcome";
import { getMessage } from "../helpers/messages";

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function orderShown(): string[] {
  const list = screen.getAllByRole("list").find((item) => item.classList.contains("order"));
  return [...(list?.children ?? [])].map((item) => item.textContent);
}

describe("Welcome", () => {
  it("says Algol is ready, in three steps, with the AIs in their order", () => {
    const onOpenSettings = vi.fn();
    render(
      <Welcome
        firefox={false}
        pinned={["gemini", "claude"]}
        shortcut={["Alt", "Shift", "S"]}
        onOpenSettings={onOpenSettings}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Algol is ready" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Pin Algol to the toolbar",
      "Your AIs and their order",
      "Move your prompt",
      "Why Algol can see chatgpt.com, claude.ai and gemini.google.com",
    ]);
    expect(screen.getByText(/puzzle piece/)).toBeTruthy();
    expect(orderShown()).toEqual(["Gemini", "Claude"]);
    expect(screen.getByText("Shift").tagName).toBe("KBD");
    expect(screen.getByRole("link", { name: "Privacy details" })).toHaveProperty(
      "href",
      PRIVACY_URL,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open Settings" }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
  });

  it("explains pinning in Firefox, and says when no shortcut is set", () => {
    render(<Welcome firefox pinned={["claude"]} onOpenSettings={vi.fn()} />);
    expect(screen.getByText(/Pin to Toolbar/)).toBeTruthy();
    expect(screen.getByText(/no shortcut set/)).toBeTruthy();
  });
});

describe("welcome App", () => {
  it("shows the stored order and the real shortcut, and opens Settings", async () => {
    vi.spyOn(fakeBrowser.commands, "getAll").mockResolvedValue([
      { name: "switch-prompt", shortcut: "Ctrl+Shift+Y" },
    ] as never);
    const openOptions = vi.spyOn(fakeBrowser.runtime, "openOptionsPage").mockResolvedValue();
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["chatgpt", "gemini"] });
    render(<App />);
    expect(await screen.findByText("Y")).toBeTruthy();
    expect(orderShown()).toEqual(["ChatGPT", "Gemini"]);
    fireEvent.click(screen.getByRole("button", { name: "Open Settings" }));
    expect(openOptions).toHaveBeenCalledOnce();
  });
});

describe("shouldWelcome", () => {
  it("welcomes a new install once, and never on an update", () => {
    expect(shouldWelcome("install", false)).toBe(true);
    expect(shouldWelcome("install", true)).toBe(false);
    expect(shouldWelcome("update", false)).toBe(false);
  });

  it("remembers in local storage that the welcome page was shown", async () => {
    await welcomedItem.setValue(true);
    expect(await fakeBrowser.storage.local.get("welcomed")).toEqual({ welcomed: true });
  });
});
