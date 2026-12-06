// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { App } from "@/popup/App";
import { popupModel, type PopupModel } from "@/popup/model";
import { Popup } from "@/popup/Popup";
import { PromptCard } from "@/popup/PromptCard";
import { pageSignalsItem } from "@/signals/store";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { copyText } from "@/ui/edit";
import { getMessage } from "../helpers/messages";

vi.mock("@/ui/edit", () => ({ insertText: vi.fn(), copyText: vi.fn() }));

const MINUTE = 60_000;

function cacheOf(claude: "ok" | "down", fetchedAt = Date.now() - 2 * MINUTE): StatusCache {
  const entry = (status: "ok" | "down") => ({ status, fetchedAt, failures: 0 });
  return { claude: entry(claude), chatgpt: entry("ok"), gemini: entry("ok") };
}

function modelOf(cache: StatusCache, online = true): PopupModel {
  return popupModel(cache, DEFAULT_SETTINGS, Date.now(), online);
}

function renderPopup(model: PopupModel, refreshing = false, onRefresh = vi.fn()) {
  render(
    <Popup
      model={model}
      refreshing={refreshing}
      refreshFailed={false}
      onRefresh={onRefresh}
      onSettings={vi.fn()}
    />,
  );
  return onRefresh;
}

const CLAUDE_TAB = {
  id: 3,
  index: 4,
  active: true,
  highlighted: true,
  pinned: false,
  incognito: false,
  windowId: 1,
};

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
  // The fake browser types these from their callback overloads, which return nothing.
  vi.spyOn(fakeBrowser.tabs, "query").mockResolvedValue([] as never);
  vi.spyOn(fakeBrowser.commands, "getAll").mockResolvedValue([] as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Popup", () => {
  it("shows that all pinned AIs work and when they were checked", () => {
    renderPopup(modelOf(cacheOf("ok")));
    expect(screen.getByText("All pinned AIs are working")).toBeTruthy();
    expect(screen.getByText("Checked 2 min ago")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Official status page/ })).toBeNull();
  });

  it("names the service that is down and links to its status page", () => {
    renderPopup(modelOf(cacheOf("down")));
    expect(screen.getByText("Claude is down")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Official status page/ });
    expect(link.getAttribute("href")).toBe("https://status.claude.com/");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("shows the incident title when the feed has one", () => {
    const cache = cacheOf("down");
    cache.claude = { status: "down", fetchedAt: Date.now(), failures: 0 };
    cache.claude.incident = { title: "Elevated errors", url: "https://stspg.io/x", updatedAt: 0 };
    renderPopup(modelOf(cache));
    expect(screen.getByText("Elevated errors")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Official status page/ });
    expect(link.getAttribute("href")).toBe("https://stspg.io/x");
  });

  it("lists pinned and other services as links that open the chat in a new tab", () => {
    renderPopup(modelOf(cacheOf("down")));
    const claude = screen.getByRole("link", { name: "Claude Down" });
    expect(claude.getAttribute("href")).toBe("https://claude.ai/");
    expect(claude.getAttribute("target")).toBe("_blank");
    expect(claude.getAttribute("rel")).toBe("noreferrer");
    expect(screen.getByRole("link", { name: "Le Chat No feed" })).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Pinned", "Others"]);
  });

  it("hides the status shapes from screen readers and keeps the words", () => {
    renderPopup(modelOf(cacheOf("ok")));
    const row = screen.getByRole("link", { name: "Claude Working" });
    expect(row.querySelector(".shape")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("says when nothing was checked yet and when the browser is offline", () => {
    renderPopup(modelOf({}, false));
    expect(screen.getByText("Not checked yet")).toBeTruthy();
    expect(screen.getByText("Offline — showing last known status")).toBeTruthy();
  });

  it("says when no pinned service has a status feed", () => {
    const settings = { ...DEFAULT_SETTINGS, pinned: ["grok" as const] };
    render(
      <Popup
        model={popupModel({}, settings, Date.now(), true)}
        refreshing={false}
        refreshFailed={false}
        onRefresh={vi.fn()}
        onSettings={vi.fn()}
      />,
    );
    expect(screen.getByText("No status feeds for your pinned AIs")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Official status page/ })).toBeNull();
  });

  it("hides the others section when every service is pinned", () => {
    const pinned = ["chatgpt", "claude", "gemini", "perplexity", "grok", "deepseek"] as const;
    const all = [...pinned, "mistral", "copilot"] as const;
    render(
      <Popup
        model={popupModel({}, { ...DEFAULT_SETTINGS, pinned: [...all] }, Date.now(), true)}
        refreshing={false}
        refreshFailed={false}
        onRefresh={vi.fn()}
        onSettings={vi.fn()}
      />,
    );
    expect(screen.queryByText("Others")).toBeNull();
  });

  it("opens the settings from a labelled button", () => {
    const onSettings = vi.fn();
    render(
      <Popup
        model={modelOf(cacheOf("ok"))}
        refreshing={false}
        refreshFailed={false}
        onRefresh={vi.fn()}
        onSettings={onSettings}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(onSettings).toHaveBeenCalledOnce();
  });

  it("has a labelled refresh button that calls back", () => {
    const onRefresh = renderPopup(modelOf(cacheOf("ok")));
    const button = screen.getByRole("button", { name: "Refresh now" });
    fireEvent.click(button);
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(button.hasAttribute("disabled")).toBe(false);
  });

  it("disables and spins the refresh button while refreshing", () => {
    renderPopup(modelOf(cacheOf("ok")), true);
    const button = screen.getByRole("button", { name: "Refresh now" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.classList.contains("spinning")).toBe(true);
  });
});

describe("App", () => {
  it("renders from storage without refreshing when the cache is fresh", async () => {
    await statusCacheItem.setValue(cacheOf("ok"));
    const requestRefresh = vi.fn(() => Promise.resolve());
    render(<App requestRefresh={requestRefresh} />);
    expect(await screen.findByText("All pinned AIs are working")).toBeTruthy();
    expect(requestRefresh).not.toHaveBeenCalled();
  });

  it("asks for one refresh when the cache is stale and spins until it ends", async () => {
    await statusCacheItem.setValue(cacheOf("ok", Date.now() - 10 * MINUTE));
    let finish = () => {};
    const requestRefresh = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<App requestRefresh={requestRefresh} />);
    const button = await screen.findByRole("button", { name: "Refresh now" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBe(true);
    });
    expect(requestRefresh).toHaveBeenCalledOnce();
    finish();
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBe(false);
    });
  });

  it("updates when the background saves a new poll", async () => {
    await statusCacheItem.setValue(cacheOf("ok"));
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByText("All pinned AIs are working");
    await statusCacheItem.setValue(cacheOf("down", Date.now()));
    expect(await screen.findByText("Claude is down")).toBeTruthy();
  });

  it("keeps the last status and says so when a refresh fails", async () => {
    await statusCacheItem.setValue(cacheOf("down"));
    const requestRefresh = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("Receiving end does not exist."))
      .mockResolvedValueOnce();
    render(<App requestRefresh={requestRefresh} />);
    const button = await screen.findByRole("button", { name: "Refresh now" });
    fireEvent.click(button);
    expect(await screen.findByText("Couldn't refresh. Showing last known status.")).toBeTruthy();
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(screen.getByText("Claude is down")).toBeTruthy();
    fireEvent.click(button);
    await waitFor(() => {
      expect(screen.queryByText("Couldn't refresh. Showing last known status.")).toBeNull();
    });
    expect(requestRefresh).toHaveBeenCalledTimes(2);
  });

  it("sends a refresh message to the background by default", async () => {
    const received: unknown[] = [];
    fakeBrowser.runtime.onMessage.addListener((message) => {
      received.push(message);
    });
    render(<App />);
    await waitFor(() => {
      expect(received).toEqual([{ type: "refresh" }]);
    });
  });

  it("follows the pinned order when the settings change", async () => {
    await statusCacheItem.setValue(cacheOf("ok"));
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByText("All pinned AIs are working");
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["gemini"] });
    await waitFor(() => {
      expect(screen.getAllByRole("link")[0]).toBe(
        screen.getByRole("link", { name: "Gemini Working" }),
      );
    });
  });
});

describe("Popup with page signals", () => {
  const HOUR = 60 * MINUTE;

  it("shows the limit's countdown, its reset time, and a warning on its row", () => {
    const now = Date.now();
    const signals = {
      claude: { limit: { seenAt: now, resetAt: now + HOUR } },
      gemini: { warning: { seenAt: now, remaining: 5 } },
    };
    renderPopup(popupModel(cacheOf("ok"), DEFAULT_SETTINGS, now, true, signals));
    expect(screen.getByText("Claude limit reached")).toBeTruthy();
    expect(screen.getByText("1:00:00")).toBeTruthy();
    expect(screen.getByText(/^until reset at /)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Claude Limit · 1h 0m" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Gemini\s*5 left\s*Working$/ })).toBeTruthy();
  });

  it("says when only the chat page showed errors, without the official link", () => {
    const signals = { claude: { error: { seenAt: Date.now() - 3 * MINUTE } } };
    renderPopup(popupModel(cacheOf("ok"), DEFAULT_SETTINGS, Date.now(), true, signals));
    expect(screen.getByText("Claude: errors on the chat page · 3 min ago")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Claude Slow (chat page)" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Official status page/ })).toBeNull();
    expect(screen.queryByText("Errors also seen on the chat page")).toBeNull();
  });

  it("keeps the official wording and link when the status page agrees", () => {
    const signals = { claude: { error: { seenAt: Date.now() } } };
    renderPopup(popupModel(cacheOf("down"), DEFAULT_SETTINGS, Date.now(), true, signals));
    expect(screen.getByText("Claude is down")).toBeTruthy();
    expect(screen.getByText("Errors also seen on the chat page")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Official status page/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Claude Down" })).toBeTruthy();
  });

  it("names the page error before any status page answered", () => {
    const signals = { claude: { error: { seenAt: Date.now() - 2 * MINUTE } } };
    renderPopup(popupModel({}, DEFAULT_SETTINGS, Date.now(), true, signals));
    expect(screen.getByText("Claude: errors on the chat page · 2 min ago")).toBeTruthy();
    expect(screen.getByText("Not checked yet")).toBeTruthy();
  });

  it("says Limit reached when the page named no reset time", () => {
    const signals = { claude: { limit: { seenAt: Date.now() } } };
    renderPopup(popupModel(cacheOf("ok"), DEFAULT_SETTINGS, Date.now(), true, signals));
    expect(screen.getByRole("link", { name: "Claude Limit reached" })).toBeTruthy();
    expect(screen.queryByText(/until reset at/)).toBeNull();
  });

  it("counts down every second, and follows new signals", async () => {
    await statusCacheItem.setValue(cacheOf("ok"));
    await pageSignalsItem.setValue({
      claude: { limit: { seenAt: Date.now(), resetAt: Date.now() + HOUR } },
    });
    render(<App requestRefresh={() => Promise.resolve()} />);
    expect(await screen.findByText("1:00:00")).toBeTruthy();
    expect(await screen.findByText("0:59:59", {}, { timeout: 2_500 })).toBeTruthy();
    await pageSignalsItem.setValue({});
    await waitFor(() => {
      expect(screen.getByText("All pinned AIs are working")).toBeTruthy();
    });
  });
});

const SECTION = {
  count: 17,
  preview: "line one\nline two",
  targets: [
    { service: "chatgpt" as const, name: "ChatGPT", slow: false, best: true },
    { service: "gemini" as const, name: "Gemini", slow: true, best: false },
  ],
};

describe("PromptCard", () => {
  it("shows the prompt's length, its preview as text, and the targets", () => {
    const onSend = vi.fn();
    render(<PromptCard section={SECTION} onSend={onSend} onCopy={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Your unsent prompt" })).toBeTruthy();
    expect(screen.getByText("17 characters")).toBeTruthy();
    expect(screen.getByText(/line one\s+line two/)).toBeTruthy();
    expect(screen.getByText("Send to")).toBeTruthy();
    expect(screen.getByText("Pasted into the box, not sent. You check it first.")).toBeTruthy();
    const best = screen.getByRole("button", { name: "ChatGPT" });
    expect(best.className).toBe("target best");
    fireEvent.click(screen.getByRole("button", { name: "Gemini · Slow" }));
    expect(onSend).toHaveBeenCalledWith("gemini");
  });

  it("renders markup in the prompt as plain text", () => {
    render(
      <PromptCard
        section={{ ...SECTION, preview: "<b>bold</b>" }}
        onSend={vi.fn()}
        onCopy={vi.fn()}
      />,
    );
    expect(screen.getByText("<b>bold</b>")).toBeTruthy();
  });

  it("says when no AI can take the prompt and offers only Copy", () => {
    render(<PromptCard section={{ ...SECTION, targets: [] }} onSend={vi.fn()} onCopy={vi.fn()} />);
    expect(screen.getByText("No working AI to move to right now.")).toBeTruthy();
    expect(screen.queryByText("Send to")).toBeNull();
    expect(screen.queryByText(/not sent/)).toBeNull();
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Copy prompt",
    ]);
  });

  it("copies the prompt and says so for 2 seconds", async () => {
    vi.useFakeTimers();
    const onCopy = vi.fn();
    render(<PromptCard section={SECTION} onSend={vi.fn()} onCopy={onCopy} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
    expect(onCopy).toHaveBeenCalledOnce();
    expect(screen.getByRole("status").textContent).toBe("Copied");
    await act(() => {
      vi.advanceTimersByTime(1_999);
    });
    expect(screen.queryByText("Copied")).not.toBeNull();
    await act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Copied")).toBeNull();
    vi.useRealTimers();
  });
});

describe("App with a chat tab", () => {
  function answerWith(prompt: unknown) {
    const sent: unknown[] = [];
    const reply = (message: { type: string }) => {
      sent.push(message);
      return Promise.resolve(message.type === "readTab" ? prompt : undefined);
    };
    vi.spyOn(fakeBrowser.runtime, "sendMessage").mockImplementation(reply as never);
    return sent;
  }

  beforeEach(async () => {
    vi.mocked(fakeBrowser.tabs.query).mockResolvedValue([CLAUDE_TAB] as never);
    await statusCacheItem.setValue(cacheOf("down"));
  });

  it("shows the active tab's prompt and moves it to the chosen AI, then closes", async () => {
    const sent = answerWith({ service: "claude", text: "line one\nline two" });
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    render(<App requestRefresh={() => Promise.resolve()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Gemini" }));
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(fakeBrowser.tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(sent).toEqual([
      { type: "readTab", tabId: 3 },
      { type: "switchTab", tabId: 3, index: 4, target: "gemini" },
    ]);
  });

  it("copies the whole prompt", async () => {
    answerWith({ service: "claude", text: "line one\nline two" });
    render(<App requestRefresh={() => Promise.resolve()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy prompt" }));
    expect(copyText).toHaveBeenCalledWith("line one\nline two");
  });

  it.each([
    ["the tab is not a supported chat page", undefined],
    ["the prompt is empty", { service: "claude", text: "" }],
  ])("has no prompt section when %s", async (_, prompt) => {
    const sent = answerWith(prompt);
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByText("Claude is down");
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(screen.queryByRole("region", { name: "Your unsent prompt" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy prompt" })).toBeNull();
  });

  it("has no prompt section when the background does not answer", async () => {
    vi.spyOn(fakeBrowser.runtime, "sendMessage").mockRejectedValue(
      new Error("Could not establish connection. Receiving end does not exist."),
    );
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByText("Claude is down");
    await act(() => Promise.resolve());
    expect(screen.queryByRole("region", { name: "Your unsent prompt" })).toBeNull();
  });

  it("asks nothing when the window has no active tab with an id", async () => {
    vi.mocked(fakeBrowser.tabs.query).mockResolvedValue([
      { ...CLAUDE_TAB, id: undefined },
    ] as never);
    const sent = answerWith(undefined);
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByText("Claude is down");
    expect(sent).toEqual([]);
  });
});

describe("footer", () => {
  it("shows the real switch shortcut", async () => {
    vi.mocked(fakeBrowser.commands.getAll).mockResolvedValue([
      { name: "switch-prompt", shortcut: "Ctrl+Shift+Y" },
    ] as never);
    render(<App requestRefresh={() => Promise.resolve()} />);
    const footer = await screen.findByRole("contentinfo");
    expect(footer.textContent).toBe("Ctrl + Shift + Y moves your prompt to the next working AI");
    expect([...footer.querySelectorAll("kbd")].map((k) => k.textContent)).toEqual([
      "Ctrl",
      "Shift",
      "Y",
    ]);
  });

  it("is hidden when the user removed the shortcut", async () => {
    vi.mocked(fakeBrowser.commands.getAll).mockResolvedValue([
      { name: "switch-prompt", shortcut: "" },
    ] as never);
    render(<App requestRefresh={() => Promise.resolve()} />);
    await screen.findByRole("button", { name: "Refresh now" });
    await waitFor(() => {
      expect(fakeBrowser.commands.getAll).toHaveBeenCalled();
    });
    // Let the resolved shortcut reach the screen before checking that nothing shows.
    await act(() => Promise.resolve());
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });
});
