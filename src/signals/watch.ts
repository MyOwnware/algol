import { findPromptBox } from "@/rescue/page";
import type { Site } from "@/sites/site";
import type { SignalMessage } from "./answer";
import type { PageSignal } from "./notice";
import { isVisible, signalsIn } from "./page";

// ChatGPT resumes an interrupted answer within seconds when the connection comes back.
export const RECOVERY_WAIT = 20_000;
// The sites render the conversation's history after load, and again when the user opens
// another chat. Its old answers and old failed messages are not news: watching starts
// once the prompt box is there and the page has been quiet this long.
export const PAGE_SETTLE = 1_000;
// A page that never falls quiet is watched anyway after this.
export const PAGE_SETTLE_LIMIT = 10_000;
// ChatGPT gives a new chat its address as it answers the first prompt: a new address this
// soon after a send is the same chat, not another one.
export const SENT_RECENTLY = 5_000;

export interface SignalWatcher {
  // Called once the user's prompt shows as sent: the next answer means the site works.
  // It also keeps the page's new address for a first prompt from looking like another chat.
  expectAnswer: () => void;
  stop: () => void;
}

// Each element is reported once, when it appears or is marked, so a message the site
// keeps on screen is not reported again and again. A recovery message is reported only
// if it still shows after RECOVERY_WAIT.
export function watchSignals(
  site: Site,
  report: (message: SignalMessage) => void,
  now: () => number,
): SignalWatcher {
  const reported = new WeakSet<Element>();
  const waiting = new Map<Element, ReturnType<typeof setTimeout>>();
  let answersBefore: Set<Element> | undefined;
  let settled = false;
  let href = location.href;
  let sentAt: number | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;

  const settle = () => {
    if (findPromptBox(site) === undefined) return;
    settled = true;
    clearTimeout(quiet);
    clearTimeout(limit);
  };
  const waitForQuiet = () => {
    clearTimeout(quiet);
    quiet = setTimeout(settle, PAGE_SETTLE);
  };
  const unsettle = () => {
    settled = false;
    waitForQuiet();
    clearTimeout(limit);
    limit = setTimeout(settle, PAGE_SETTLE_LIMIT);
  };
  const openedAnotherChat = () => {
    if (location.href === href) return false;
    href = location.href;
    return sentAt === undefined || now() - sentAt >= SENT_RECENTLY;
  };

  // Offline, every site fails to send: that is the user's network, not the site.
  const counts = (signal: PageSignal) => signal.kind !== "error" || navigator.onLine;

  const confirm = (element: Element) => {
    waiting.delete(element);
    if (element.isConnected && isVisible(element) && navigator.onLine) {
      report({ type: "pageSignal", signal: { kind: "error" } });
    }
  };

  // The marker and its message are nested elements of one notice: one timer for both.
  const wait = (element: Element) => {
    const known = [...waiting.keys()].some((o) => o.contains(element) || element.contains(o));
    if (known) return;
    const timer = setTimeout(() => {
      confirm(element);
    }, RECOVERY_WAIT);
    waiting.set(element, timer);
  };

  const onRecords = (records: MutationRecord[]) => {
    if (openedAnotherChat()) unsettle();
    if (settled) findSignals(records);
    else if (records.some(isPageChange)) waitForQuiet();
    if (answersBefore && hasNewAnswer(site, answersBefore)) {
      answersBefore = undefined;
      report({ type: "answered" });
    }
  };

  const findSignals = (records: MutationRecord[]) => {
    const sent = new Set<string>();
    for (const { element, signal, recovering } of signalsIn(site, records, now())) {
      if (reported.has(element)) continue;
      reported.add(element);
      const key = JSON.stringify(signal);
      if (!counts(signal) || sent.has(key)) continue;
      if (recovering) {
        wait(element);
        continue;
      }
      sent.add(key);
      report({ type: "pageSignal", signal });
    }
  };

  const observer = new MutationObserver(onRecords);
  unsettle();
  const attributes = site.markerAttributes.length > 0;
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    ...(attributes && { attributes, attributeFilter: [...site.markerAttributes] }),
  });
  return {
    expectAnswer() {
      answersBefore = new Set(answers(site));
      sentAt = now();
    },
    stop() {
      observer.disconnect();
      clearTimeout(quiet);
      clearTimeout(limit);
      for (const timer of waiting.values()) clearTimeout(timer);
      waiting.clear();
    },
  };
}

// Algol's own pill and notices do not make the page busy.
function isPageChange({ target }: MutationRecord): boolean {
  const element = target instanceof Element ? target : target.parentElement;
  return element?.closest("algol-dock") == null;
}

function answers(site: Site): Element[] {
  return [...document.querySelectorAll(site.answerText.join(", "))];
}

// The answer is checked for words, not read: an empty one is still loading.
function hasNewAnswer(site: Site, before: Set<Element>): boolean {
  return answers(site).some((answer) => !before.has(answer) && answer.textContent.trim() !== "");
}
