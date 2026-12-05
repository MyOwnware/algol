// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { settingsItem } from "@/core/settings";
import { chatgpt } from "@/sites/chatgpt";
import { claude } from "@/sites/claude";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { showPill } from "@/switch/mount";
import { Pill } from "@/switch/Pill";
import { watchPill } from "@/switch/watch";
import { getMessage } from "../helpers/messages";

function entry(status: "ok" | "degraded" | "down") {
  return { status, fetchedAt: 0, failures: 0 };
}

function cacheWith(claudeStatus: "ok" | "degraded" | "down"): StatusCache {
  return { claude: entry(claudeStatus), chatgpt: entry("ok"), gemini: entry("ok") };
}

function addClaudeBox(): HTMLElement {
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.testid = "chat-input";
  document.body.append(box);
  return box;
}

const pillHost = () => document.querySelector("algol-pill");
const pillButton = (name: string) =>
  [...(pillHost()?.shadowRoot?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent === name || b.getAttribute("aria-label") === name,
  );

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("Pill", () => {
  it("says the AI has problems and offers the target", () => {
    const onSwitch = vi.fn();
    const onHide = vi.fn();
    render(<Pill status="down" target={chatgpt} onSwitch={onSwitch} onHide={onHide} />);
    expect(screen.getByRole("region", { name: "This AI is having problems" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch to ChatGPT" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(onSwitch).toHaveBeenCalledOnce();
    expect(onHide).toHaveBeenCalledOnce();
  });
});

describe("showPill", () => {
  const props = { status: "down" as const, target: chatgpt, onSwitch: vi.fn(), onHide: vi.fn() };

  it("places the pill near the prompt box", () => {
    addClaudeBox();
    const pill = showPill(claude, props);
    const anchor = pillHost()?.shadowRoot?.querySelector<HTMLElement>(".anchor");
    expect(anchor?.hidden).toBe(false);
    expect(anchor?.style.top).toBe("8px");
    pill.close();
    expect(pillHost()).toBeNull();
  });

  it("hides the pill while the page has no prompt box", () => {
    const pill = showPill(claude, props);
    expect(pillHost()?.shadowRoot?.querySelector<HTMLElement>(".anchor")?.hidden).toBe(true);
    pill.close();
  });

  it("places it again once per frame", async () => {
    addClaudeBox();
    const pill = showPill(claude, props);
    const frame = vi.spyOn(window, "requestAnimationFrame");
    pill.place();
    pill.place();
    dispatchEvent(new Event("resize"));
    expect(frame).toHaveBeenCalledOnce();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    pill.place();
    expect(frame).toHaveBeenCalledTimes(3);
    pill.close();
  });
});

describe("watchPill", () => {
  it("shows the pill while the site is down, and follows status changes", async () => {
    addClaudeBox();
    await statusCacheItem.setValue(cacheWith("down"));
    const watcher = watchPill(claude, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });

    await statusCacheItem.setValue(cacheWith("ok"));
    await vi.waitFor(() => {
      expect(pillHost()).toBeNull();
    });
    watcher.stop();
  });

  it("follows the pinned order when settings change", async () => {
    addClaudeBox();
    await statusCacheItem.setValue(cacheWith("degraded"));
    const watcher = watchPill(claude, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });
    await settingsItem.setValue({ refreshMinutes: 5, pinned: ["claude", "gemini"] });
    await vi.waitFor(() => {
      expect(pillButton("Switch to Gemini")).toBeTruthy();
    });
    watcher.stop();
    expect(pillHost()).toBeNull();
  });

  it("starts a switch from the pill", async () => {
    addClaudeBox();
    await statusCacheItem.setValue(cacheWith("down"));
    const onSwitch = vi.fn();
    const watcher = watchPill(claude, onSwitch);
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });
    pillButton("Switch to ChatGPT")?.click();
    expect(onSwitch).toHaveBeenCalledOnce();
    watcher.place();
    watcher.stop();
  });

  it("stays hidden after Hide until the status changes", async () => {
    addClaudeBox();
    await statusCacheItem.setValue(cacheWith("down"));
    const watcher = watchPill(claude, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Hide")).toBeTruthy();
    });
    pillButton("Hide")?.click();
    await vi.waitFor(() => {
      expect(pillHost()).toBeNull();
    });

    await statusCacheItem.setValue({ ...cacheWith("down"), gemini: entry("down") });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(pillHost()).toBeNull();

    await statusCacheItem.setValue(cacheWith("degraded"));
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });
    watcher.stop();
  });
});
