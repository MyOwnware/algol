// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem, type Settings } from "@/core/settings";
import { App } from "@/options/App";
import { Options, SOURCE_URL, type OptionsProps } from "@/options/Options";
import { getMessage } from "../helpers/messages";

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderOptions(changes: Partial<OptionsProps> = {}) {
  const props: OptionsProps = {
    settings: { ...DEFAULT_SETTINGS },
    alertsAllowed: true,
    onAlert: vi.fn(() => Promise.resolve(true)),
    shortcut: ["Alt", "Shift", "S"],
    firefox: false,
    version: "1.2.3",
    onChange: vi.fn(),
    onOpenShortcuts: vi.fn(),
    onReset: vi.fn(() => Promise.resolve()),
    ...changes,
  };
  render(<Options {...props} />);
  return props;
}

const LIMIT = "Tell me when my usage limit resets";
const OUTAGE = "Tell me when a pinned AI goes down or comes back";

function rows(): string[] {
  return screen.getAllByRole("listitem").flatMap((item) => {
    const name = item.querySelector(".name")?.textContent;
    return name ? [name] : [];
  });
}

describe("Options", () => {
  it("lists every AI in order with its feed, pin and move buttons", () => {
    renderOptions();
    expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
    expect(rows()).toEqual([
      "Claude",
      "ChatGPT",
      "Gemini",
      "Perplexity",
      "Grok",
      "DeepSeek",
      "Le Chat",
      "Copilot",
    ]);
    const grok = screen.getAllByRole("listitem").find((item) => item.textContent.includes("Grok"));
    expect(grok?.textContent).toContain("no feed");
    expect(screen.getByRole("checkbox", { name: "Pin Claude" })).toHaveProperty("checked", true);
    expect(screen.getByRole("checkbox", { name: "Pin Grok" })).toHaveProperty("checked", false);
    expect(screen.getByText("Version 1.2.3 · GPL-3.0")).toBeTruthy();
  });

  it("moves an AI up, and the failover order follows", () => {
    const { onChange } = renderOptions();
    fireEvent.click(screen.getByRole("button", { name: "Move Gemini up" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ pinned: ["claude", "gemini", "chatgpt"] }),
    );
  });

  it("does nothing past either end, and keeps those buttons focusable", () => {
    const { onChange } = renderOptions();
    const top = screen.getByRole("button", { name: "Move Claude up" });
    expect(top.getAttribute("aria-disabled")).toBe("true");
    expect(top.hasAttribute("disabled")).toBe(false);
    fireEvent.click(top);
    fireEvent.click(screen.getByRole("button", { name: "Move Copilot down" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("pins and unpins an AI", () => {
    const { onChange } = renderOptions();
    fireEvent.click(screen.getByRole("checkbox", { name: "Pin Grok" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ pinned: ["claude", "chatgpt", "gemini", "grok"] }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Pin Claude" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ pinned: ["chatgpt", "gemini"] }),
    );
  });

  it("keeps the last pinned AI and says why, in its row", () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, pinned: ["gemini"] };
    const { onChange } = renderOptions({ settings });
    fireEvent.click(screen.getByRole("checkbox", { name: "Pin Gemini" }));
    expect(onChange).not.toHaveBeenCalled();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Keep at least one AI pinned.");
    expect(alert.closest("li")?.textContent).toContain("Gemini");
    fireEvent.click(screen.getByRole("button", { name: "Move Gemini down" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("hides the refusal once another AI is pinned", () => {
    renderOptions({ settings: { ...DEFAULT_SETTINGS, pinned: ["gemini"] } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Pin Gemini" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Pin Claude" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("changes the check interval and both options", () => {
    const { onChange } = renderOptions();
    fireEvent.change(screen.getByRole("combobox", { name: "Check status every" }), {
      target: { value: "15" },
    });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ refreshMinutes: 15 }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Save what I type so I can restore it" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ rescue: false }));
    const detection = "Notice errors and usage limits on chat pages";
    fireEvent.click(screen.getByRole("checkbox", { name: detection }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ detection: false }));
  });

  it("shows the shortcut and opens Chrome's shortcut page", () => {
    const { onOpenShortcuts } = renderOptions();
    expect(screen.getByText("Shift").tagName).toBe("KBD");
    fireEvent.click(screen.getByRole("button", { name: "Change shortcut" }));
    expect(onOpenShortcuts).toHaveBeenCalledOnce();
  });

  it("says where Firefox changes the shortcut, and when there is none", () => {
    renderOptions({ firefox: true, shortcut: undefined });
    expect(screen.getByText(/no shortcut set/)).toBeTruthy();
    expect(screen.getByText(/Manage Extension Shortcuts/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change shortcut" })).toBeNull();
  });

  it("shows an alert on only while notifications are allowed", () => {
    const settings = { ...DEFAULT_SETTINGS, limitAlerts: true };
    renderOptions({ settings });
    expect(screen.getByRole("checkbox", { name: LIMIT })).toHaveProperty("checked", true);
    expect(screen.getByRole("checkbox", { name: OUTAGE })).toHaveProperty("checked", false);
    cleanup();
    renderOptions({ settings, alertsAllowed: false });
    expect(screen.getByRole("checkbox", { name: LIMIT })).toHaveProperty("checked", false);
  });

  it("turns an alert on, and explains when notifications are refused", async () => {
    const onAlert = vi.fn(() => Promise.resolve(false));
    renderOptions({ onAlert, alertsAllowed: false });
    fireEvent.click(screen.getByRole("checkbox", { name: OUTAGE }));
    expect(onAlert).toHaveBeenCalledWith("outageAlerts", true);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Notifications are not allowed",
    );
    onAlert.mockResolvedValue(true);
    fireEvent.click(screen.getByRole("checkbox", { name: LIMIT }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("lists the status hosts and links to the source", () => {
    renderOptions();
    const privacy = within(screen.getByRole("region", { name: "Privacy" }));
    for (const host of ["status.openai.com", "status.claude.com", "www.google.com"]) {
      expect(privacy.getByText(host)).toBeTruthy();
    }
    expect(privacy.getByRole("link", { name: "View source on GitHub" })).toHaveProperty(
      "href",
      SOURCE_URL,
    );
  });

  it("asks in the page before resetting everything, and can be cancelled", async () => {
    const { onReset } = renderOptions();
    fireEvent.click(screen.getByRole("button", { name: "Reset everything" }));
    const question = screen.getByRole("group", {
      name: "Delete everything Algol keeps and restore the default settings?",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(within(question).getByRole("button", { name: "Cancel" }));
    });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(onReset).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset everything" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Everything was reset.",
    );
  });
});

// The fake browser has no permissions API. Plain functions, not spies: Preact removes the
// listeners on a timer, after the spies of a test would be restored.
function fakePermissions() {
  const state = { granted: false, answer: false, removed: [] as (() => void)[] };
  const request = vi.fn(() => {
    state.granted ||= state.answer;
    return Promise.resolve(state.answer);
  });
  const listen = (listeners: (() => void)[]) => ({
    addListener: (listener: () => void) => listeners.push(listener),
    removeListener: () => undefined,
  });
  const remove = vi.fn(() => {
    state.granted = false;
    return Promise.resolve(true);
  });
  Object.assign(fakeBrowser.permissions, {
    contains: () => Promise.resolve(state.granted),
    request,
    remove,
    onAdded: listen([]),
    onRemoved: listen(state.removed),
  });
  return {
    state,
    request,
    remove,
    revoke() {
      state.granted = false;
      for (const listener of state.removed) listener();
    },
  };
}

let permissions: ReturnType<typeof fakePermissions>;

describe("options App", () => {
  beforeEach(() => {
    vi.spyOn(fakeBrowser.commands, "getAll").mockResolvedValue([
      { name: "switch-prompt", shortcut: "Alt+Shift+S" },
    ] as never);
    vi.spyOn(fakeBrowser.runtime, "getManifest").mockReturnValue({ version: "0.1.0" } as never);
    permissions = fakePermissions();
  });

  it("asks for the notifications permission and saves the alert once it is granted", async () => {
    permissions.state.answer = true;
    render(<App />);
    fireEvent.click(await screen.findByRole("checkbox", { name: LIMIT }));
    expect(permissions.request).toHaveBeenCalledWith({ permissions: ["notifications"] });
    await waitFor(async () => {
      expect((await settingsItem.getValue()).limitAlerts).toBe(true);
    });
  });

  it("keeps the alert off when the permission is refused, and turns one off without asking", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, outageAlerts: true });
    permissions.state.granted = true;
    render(<App />);
    const limit = await screen.findByRole("checkbox", { name: LIMIT });
    fireEvent.click(limit);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((await settingsItem.getValue()).limitAlerts).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: OUTAGE }));
    await waitFor(async () => {
      expect((await settingsItem.getValue()).outageAlerts).toBe(false);
    });
    expect(permissions.request).toHaveBeenCalledOnce();
  });

  it("gives the permission back once both alerts are off, and asks again after", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, limitAlerts: true, outageAlerts: true });
    permissions.state.granted = true;
    permissions.state.answer = true;
    render(<App />);
    fireEvent.click(await screen.findByRole("checkbox", { name: LIMIT, checked: true }));
    await waitFor(async () => {
      expect((await settingsItem.getValue()).limitAlerts).toBe(false);
    });
    expect(permissions.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: OUTAGE }));
    await waitFor(() => {
      expect(permissions.remove).toHaveBeenCalledWith({ permissions: ["notifications"] });
    });
    expect(await settingsItem.getValue()).toMatchObject({
      limitAlerts: false,
      outageAlerts: false,
    });

    fireEvent.click(screen.getByRole("checkbox", { name: LIMIT }));
    await waitFor(() => {
      expect(permissions.request).toHaveBeenCalledOnce();
    });
  });

  it("shows the alerts off once the permission is taken back", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, limitAlerts: true });
    permissions.state.granted = true;
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: LIMIT })).toHaveProperty("checked", true);
    });
    permissions.revoke();
    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: LIMIT })).toHaveProperty("checked", false);
    });
    cleanup();
  });

  it("saves a change at once and follows the stored settings", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Move Gemini up" }));
    await waitFor(async () => {
      expect((await settingsItem.getValue()).pinned).toEqual(["claude", "gemini", "chatgpt"]);
    });
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, refreshMinutes: 10 });
    await waitFor(() => {
      expect(screen.getByRole("combobox")).toHaveProperty("value", "10");
    });
    expect(screen.getByText("Alt").tagName).toBe("KBD");
  });

  it("hides the refusal when the settings change elsewhere, as after a reset", async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["gemini"] });
    render(<App />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Pin Gemini" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    await settingsItem.setValue({ ...DEFAULT_SETTINGS });
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(screen.getByRole("checkbox", { name: "Pin Claude" })).toHaveProperty("checked", true);
  });

  it("asks the background to reset everything, and opens the shortcut page", async () => {
    const sent: unknown[] = [];
    fakeBrowser.runtime.onMessage.addListener((message) => {
      sent.push(message);
    });
    const opened = vi.spyOn(fakeBrowser.tabs, "create").mockResolvedValue({} as never);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Change shortcut" }));
    expect(opened).toHaveBeenCalledWith({ url: "chrome://extensions/shortcuts" });
    fireEvent.click(screen.getByRole("button", { name: "Reset everything" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      expect(sent).toEqual([{ type: "resetAll" }]);
    });
  });
});
