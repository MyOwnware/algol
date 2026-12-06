// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceId } from "@/core/services";
import type { SignalMessage } from "@/signals/answer";
import {
  PAGE_SETTLE,
  PAGE_SETTLE_LIMIT,
  RECOVERY_WAIT,
  SENT_RECENTLY,
  watchSignals,
  type SignalWatcher,
} from "@/signals/watch";
import { sites, type Site } from "@/sites/site";

// Saturday 5 December 2026, 14:00 in the test's own time zone.
const NOW = new Date(2026, 11, 5, 14, 0).getTime();
const ERROR = { type: "pageSignal", signal: { kind: "error" } };

let report: ReturnType<typeof vi.fn<(message: SignalMessage) => void>>;
let watcher: SignalWatcher | undefined;

function siteOf(service: ServiceId): Site {
  const site = sites.find((s) => s.service === service);
  if (site === undefined) throw new Error(`No site ${service}`);
  return site;
}

function fixture(name: string): string {
  return readFileSync(join(import.meta.dirname, `../fixtures/signals/${name}.html`), "utf8");
}

function add(html: string): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.body.append(holder);
  return holder;
}

// MutationObserver callbacks run as a microtask after the change.
const flush = () => vi.advanceTimersByTimeAsync(0);

const PROMPT_BOXES: Record<ServiceId, string> = {
  claude: '<div data-testid="chat-input" contenteditable="true"></div>',
  chatgpt: '<textarea name="prompt"></textarea>',
  gemini: '<rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>',
} as Record<ServiceId, string>;

function start(service: ServiceId): SignalWatcher {
  watcher = watchSignals(siteOf(service), report, () => NOW);
  return watcher;
}

// The page has its prompt box and has settled: what comes next is news.
async function watch(service: ServiceId): Promise<SignalWatcher> {
  add(PROMPT_BOXES[service]);
  const started = start(service);
  await vi.advanceTimersByTimeAsync(PAGE_SETTLE);
  return started;
}

// happy-dom has no layout: elements get a size, and screen-reader-only text is 1 px.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  report = vi.fn();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const size = this.closest(".sr-only") ? 1 : 100;
    return DOMRect.fromRect({ width: size, height: size });
  });
});

afterEach(() => {
  history.replaceState(null, "", "/");
  watcher?.stop();
  watcher = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe.each([
  ["claude", "claude-error"],
  ["chatgpt", "chatgpt-error"],
  ["gemini", "gemini-error"],
] as const)("on %s, the captured error", (service, name) => {
  it("is reported once", async () => {
    await watch(service);
    add(fixture(name));
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("is not reported while the browser is offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await watch(service);
    add(fixture(name));
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("ChatGPT's interrupted connection, signed in", () => {
  it("is an error once it has stayed for 20 seconds, reported once", async () => {
    await watch("chatgpt");
    add(fixture("chatgpt-recovery"));
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT - 1);
    expect(report).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("is nothing when the connection recovers sooner", async () => {
    await watch("chatgpt");
    const holder = add(fixture("chatgpt-recovery"));
    await vi.advanceTimersByTimeAsync(5_000);
    holder.remove();
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
  });

  it("is nothing when it is hidden by then", async () => {
    await watch("chatgpt");
    const holder = add(fixture("chatgpt-recovery"));
    await vi.advanceTimersByTimeAsync(5_000);
    holder.style.display = "none";
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    ["when it appears", 0],
    ["20 seconds later", RECOVERY_WAIT - 1],
  ])("is nothing while the browser is offline %s", async (_, offlineAfter) => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(offlineAfter > 0);
    await watch("chatgpt");
    add(fixture("chatgpt-recovery"));
    await vi.advanceTimersByTimeAsync(offlineAfter);
    online.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
  });

  it("is nothing when it never shows", async () => {
    await watch("chatgpt");
    add(`<div style="display: none">${fixture("chatgpt-recovery")}</div>`);
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
  });

  it("is found by its message alone when the marker's class changes", async () => {
    await watch("chatgpt");
    add(fixture("chatgpt-recovery").replace("text-chatgpt-recovery", "lorem"));
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("is forgotten when the watcher stops", async () => {
    const stop = await watch("chatgpt");
    add(fixture("chatgpt-recovery"));
    await vi.advanceTimersByTimeAsync(5_000);
    stop.stop();
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
  });
});

describe("structural markers", () => {
  it("find Claude's message once it is marked as failed", async () => {
    await watch("claude");
    const holder = add('<div data-cds="UserMessage" data-state="sending"><p>lorem</p></div>');
    await flush();
    expect(report).not.toHaveBeenCalled();
    holder.firstElementChild?.setAttribute("data-state", "failed");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("do not count ChatGPT's stalled answer, only the failure after it", async () => {
    await watch("chatgpt");
    const holder = add(fixture("chatgpt-stalled"));
    await flush();
    expect(report).not.toHaveBeenCalled();
    holder
      .querySelector("[data-conversation-recovery-status]")
      ?.setAttribute("data-conversation-recovery-status", "failed");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("report a message the site keeps on screen only once", async () => {
    await watch("chatgpt");
    const holder = add(fixture("chatgpt-error"));
    await flush();
    holder.querySelector('[role="status"]')?.append(document.createElement("span"));
    await flush();
    expect(report).toHaveBeenCalledOnce();
  });

  it("ignore Gemini's plain snack bar", async () => {
    await watch("gemini");
    add("<mat-snack-bar-container><div>Copied to clipboard</div></mat-snack-bar-container>");
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("notices", () => {
  it("find a known message the site adds", async () => {
    await watch("chatgpt");
    add("<div><p>Something went wrong.</p></div>");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("read a limit split across elements, with its reset time", async () => {
    await watch("claude");
    add("<div><span>5-hour limit reached</span> <span>∙</span> <span>resets 3:00 PM</span></div>");
    await flush();
    const resetAt = new Date(2026, 11, 5, 15, 0).getTime();
    expect(report.mock.calls).toEqual([
      [{ type: "pageSignal", signal: { kind: "limit", resetAt } }],
    ]);
  });

  it("find a message that replaces the text of an element", async () => {
    await watch("claude");
    const holder = add("<p>lorem</p>");
    await flush();
    const text = holder.querySelector("p")?.firstChild;
    if (text) text.nodeValue = "Approaching weekly limit";
    await flush();
    expect(report.mock.calls).toEqual([[{ type: "pageSignal", signal: { kind: "warning" } }]]);
  });

  it("report a limit even while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await watch("gemini");
    add("<div>You've reached your usage limit</div>");
    await flush();
    expect(report.mock.calls).toEqual([[{ type: "pageSignal", signal: { kind: "limit" } }]]);
  });

  it.each([
    ["the answer", fixture("chatgpt-answer").replace(">lorem<", ">Something went wrong.<")],
    [
      "the signed-in answer",
      fixture("chatgpt-answer-signed-in").replace(">lorem<", ">Something went wrong.<"),
    ],
    [
      "the user's message",
      '<div data-user-message-bubble="true"><p>Something went wrong.</p></div>',
    ],
    ["the prompt box", '<div contenteditable="true"><p>Something went wrong.</p></div>'],
    ["screen-reader-only text", '<span class="sr-only">Something went wrong.</span>'],
    ["a tooltip", '<div role="tooltip">Something went wrong.</div>'],
    ["a hidden element", '<div style="display: none">Something went wrong.</div>'],
    ["the sidebar", "<nav><a>Something went wrong.</a></nav>"],
    ["Algol's own notices", "<algol-dock><p>Something went wrong.</p></algol-dock>"],
    ["a paragraph", `<p>Something went wrong. ${"lorem ".repeat(60)}</p>`],
    [
      "a message about the chat itself",
      "<div><p>There was a problem preparing your chat.</p></div>",
    ],
  ])("never come from %s", async (_, html) => {
    await watch("chatgpt");
    add(html);
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("expectAnswer", () => {
  it.each([
    ["claude", "claude-answer"],
    ["chatgpt", "chatgpt-answer"],
    ["chatgpt", "chatgpt-answer-signed-in"],
    ["gemini", "gemini-answer"],
  ] as const)("on %s, reports the next answer %s once", async (service, name) => {
    (await watch(service)).expectAnswer();
    add(fixture(name));
    await flush();
    add(fixture(name));
    await flush();
    expect(report.mock.calls).toEqual([[{ type: "answered" }]]);
  });

  it("waits for the answer's first words", async () => {
    (await watch("gemini")).expectAnswer();
    const holder = add(fixture("gemini-answer").replace(">lorem<", "><"));
    await flush();
    expect(report).not.toHaveBeenCalled();
    holder.querySelector("p")?.append("lorem");
    await flush();
    expect(report.mock.calls).toEqual([[{ type: "answered" }]]);
  });

  it("does not count answers that were there before, or any answer without a sent prompt", async () => {
    add(fixture("claude-answer"));
    const signals = await watch("claude");
    add(fixture("claude-answer"));
    await flush();
    signals.expectAnswer();
    add("<p>lorem</p>");
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("the history rendered after load", () => {
  it.each([
    ["claude", "claude-error"],
    ["chatgpt", "chatgpt-error"],
    ["chatgpt", "chatgpt-recovery"],
    ["gemini", "gemini-error"],
  ] as const)("on %s, %s is not news", async (service, name) => {
    add(PROMPT_BOXES[service]);
    start(service);
    add(fixture(name));
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE + RECOVERY_WAIT);
    expect(report).not.toHaveBeenCalled();
    add(fixture(name));
    await flush();
    await vi.advanceTimersByTimeAsync(RECOVERY_WAIT);
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("keeps the page settling while it changes", async () => {
    add(PROMPT_BOXES.chatgpt);
    start("chatgpt");
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(PAGE_SETTLE - 100);
      add("<p>lorem</p>");
    }
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE - 100);
    add("<p>Something went wrong.</p>");
    await flush();
    expect(report).not.toHaveBeenCalled();
  });

  it("waits for the prompt box", async () => {
    start("chatgpt");
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE * 2);
    add("<p>Something went wrong.</p>");
    await flush();
    expect(report).not.toHaveBeenCalled();
    add(PROMPT_BOXES.chatgpt);
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE);
    add("<p>Something went wrong.</p>");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("does not count Algol's own notices as the page changing", async () => {
    add(PROMPT_BOXES.chatgpt);
    const dock = add("<algol-dock></algol-dock>").firstElementChild;
    start("chatgpt");
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE - 100);
    dock?.append(document.createElement("p"));
    await vi.advanceTimersByTimeAsync(100);
    add("<p>Something went wrong.</p>");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("watches a page that never falls quiet after a while", async () => {
    add(PROMPT_BOXES.chatgpt);
    start("chatgpt");
    for (let at = 0; at < PAGE_SETTLE_LIMIT; at += PAGE_SETTLE / 2) {
      add("<p>lorem</p>");
      await vi.advanceTimersByTimeAsync(PAGE_SETTLE / 2);
    }
    add("<p>Something went wrong.</p>");
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });
});

describe("opening another chat in the page", () => {
  let clock = NOW;

  async function watchWithClock(): Promise<SignalWatcher> {
    clock = NOW;
    add(PROMPT_BOXES.claude);
    watcher = watchSignals(siteOf("claude"), report, () => clock);
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE);
    return watcher;
  }

  it("does not count that chat's history", async () => {
    await watchWithClock();
    history.pushState(null, "", "/chat/lorem");
    add(fixture("claude-error"));
    await vi.advanceTimersByTimeAsync(PAGE_SETTLE);
    expect(report).not.toHaveBeenCalled();
    add(fixture("claude-error"));
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("is not what happens when the page takes a new address as it answers a prompt", async () => {
    const signals = await watchWithClock();
    signals.expectAnswer();
    clock += SENT_RECENTLY - 1;
    history.pushState(null, "", "/chat/lorem");
    add(fixture("claude-error"));
    await flush();
    expect(report.mock.calls).toEqual([[ERROR]]);
  });

  it("is what a new address means once the last prompt is older", async () => {
    const signals = await watchWithClock();
    signals.expectAnswer();
    clock += SENT_RECENTLY;
    history.pushState(null, "", "/chat/lorem");
    add(fixture("claude-error"));
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});
