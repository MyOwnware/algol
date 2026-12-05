import type { Site } from "@/sites/site";
import type { SignalMessage } from "./answer";
import { signalsIn } from "./page";

export interface SignalWatcher {
  // Called once the user's prompt shows as sent: the next answer means the site works.
  expectAnswer: () => void;
  stop: () => void;
}

// Each element is reported once, when it appears or is marked, so a message the site
// keeps on screen is not reported again and again.
export function watchSignals(
  site: Site,
  report: (message: SignalMessage) => void,
  now: () => number,
): SignalWatcher {
  const reported = new WeakSet<Element>();
  let answersBefore: Set<Element> | undefined;

  const onRecords = (records: MutationRecord[]) => {
    const sent = new Set<string>();
    for (const { element, signal } of signalsIn(site, records, now())) {
      if (reported.has(element)) continue;
      reported.add(element);
      // Offline, every site fails to send: that is the user's network, not the site.
      const key = JSON.stringify(signal);
      if ((signal.kind === "error" && !navigator.onLine) || sent.has(key)) continue;
      sent.add(key);
      report({ type: "pageSignal", signal });
    }
    if (answersBefore && hasNewAnswer(site, answersBefore)) {
      answersBefore = undefined;
      report({ type: "answered" });
    }
  };

  const observer = new MutationObserver(onRecords);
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
    },
    stop() {
      observer.disconnect();
    },
  };
}

function answers(site: Site): Element[] {
  return [...document.querySelectorAll(site.answerText.join(", "))];
}

// The answer is checked for words, not read: an empty one is still loading.
function hasNewAnswer(site: Site, before: Set<Element>): boolean {
  return answers(site).some((answer) => !before.has(answer) && answer.textContent.trim() !== "");
}
