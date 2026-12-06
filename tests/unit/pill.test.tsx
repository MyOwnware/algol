// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { chatgpt } from "@/sites/chatgpt";
import { claude } from "@/sites/claude";
import { pageSignalsItem } from "@/signals/store";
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
    render(
      <Pill problem="down" source="claude" target={chatgpt} onSwitch={onSwitch} onHide={onHide} />,
    );
    expect(screen.getByRole("region", { name: "This AI is having problems" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch to ChatGPT" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(onSwitch).toHaveBeenCalledOnce();
    expect(onHide).toHaveBeenCalledOnce();
  });

  it.each([
    ["15:00", "Claude limit reached · resets 15:00"],
    [undefined, "Claude limit reached"],
  ])("says the user's limit is reached, with its reset time %s", (resets, text) => {
    render(
      <Pill
        problem="limit"
        source="claude"
        resets={resets}
        target={chatgpt}
        onSwitch={vi.fn()}
        onHide={vi.fn()}
      />,
    );
    expect(screen.getByRole("region", { name: text }).textContent).toContain(text);
  });
});

describe("showPill", () => {
  it("shows the pill in its shadow root inside the given parent, and removes it", () => {
    const parent = document.createElement("div");
    document.body.append(parent);
    const close = showPill(parent, {
      problem: "down",
      source: "claude",
      target: chatgpt,
      onSwitch: vi.fn(),
      onHide: vi.fn(),
    });
    expect(parent.querySelector("algol-pill")?.shadowRoot?.querySelector("style")).not.toBeNull();
    close();
    expect(pillHost()).toBeNull();
  });
});

describe("watchPill", () => {
  it("shows the pill while the site is down, and follows status changes", async () => {
    await statusCacheItem.setValue(cacheWith("down"));
    const stop = watchPill(claude, document.body, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });

    await statusCacheItem.setValue(cacheWith("ok"));
    await vi.waitFor(() => {
      expect(pillHost()).toBeNull();
    });
    stop();
  });

  it("follows the pinned order when settings change", async () => {
    await statusCacheItem.setValue(cacheWith("degraded"));
    const stop = watchPill(claude, document.body, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, pinned: ["claude", "gemini"] });
    await vi.waitFor(() => {
      expect(pillButton("Switch to Gemini")).toBeTruthy();
    });
    stop();
    expect(pillHost()).toBeNull();
  });

  it("starts a switch from the pill", async () => {
    await statusCacheItem.setValue(cacheWith("down"));
    const onSwitch = vi.fn();
    const stop = watchPill(claude, document.body, onSwitch);
    await vi.waitFor(() => {
      expect(pillButton("Switch to ChatGPT")).toBeTruthy();
    });
    pillButton("Switch to ChatGPT")?.click();
    expect(onSwitch).toHaveBeenCalledOnce();
    stop();
  });

  it("stays hidden after Hide until the status changes", async () => {
    await statusCacheItem.setValue(cacheWith("down"));
    const stop = watchPill(claude, document.body, vi.fn());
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
    stop();
  });

  it("shows the pill after an error on the site's page, and when the user's limit is reached", async () => {
    await statusCacheItem.setValue(cacheWith("ok"));
    const stop = watchPill(claude, document.body, vi.fn());
    await pageSignalsItem.setValue({ claude: { error: { seenAt: Date.now() } } });
    await vi.waitFor(() => {
      expect(pillHost()?.shadowRoot?.textContent).toContain("This AI is having problems");
    });
    await pageSignalsItem.setValue({ claude: { limit: { seenAt: Date.now() } } });
    await vi.waitFor(() => {
      expect(pillHost()?.shadowRoot?.textContent).toContain("Claude limit reached");
    });
    await pageSignalsItem.setValue({});
    await vi.waitFor(() => {
      expect(pillHost()).toBeNull();
    });
    stop();
  });

  it("names the reset time and never switches to an AI at its limit", async () => {
    await statusCacheItem.setValue(cacheWith("ok"));
    const resetAt = Date.now() + 3_600_000;
    await pageSignalsItem.setValue({
      claude: { limit: { seenAt: Date.now(), resetAt } },
      chatgpt: { limit: { seenAt: Date.now() } },
    });
    const stop = watchPill(claude, document.body, vi.fn());
    await vi.waitFor(() => {
      expect(pillButton("Switch to Gemini")).toBeTruthy();
    });
    expect(pillHost()?.shadowRoot?.textContent).toContain("Claude limit reached · resets ");
    stop();
  });
});
