// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { DEFAULT_SETTINGS, settingsItem } from "@/core/settings";
import { App } from "@/popup/App";
import { popupModel, type PopupModel } from "@/popup/model";
import { Popup } from "@/popup/Popup";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { getMessage } from "../helpers/messages";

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
    <Popup model={model} refreshing={refreshing} refreshFailed={false} onRefresh={onRefresh} />,
  );
  return onRefresh;
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

afterEach(cleanup);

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
      />,
    );
    expect(screen.queryByText("Others")).toBeNull();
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
