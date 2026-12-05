import type { Site } from "@/sites/site";

// Sites fill and replace their prompt box while they load.
export const BOX_SETTLE = 1_000;
export const BOX_TIMEOUT = 15_000;

const BLOCK = /^(P|DIV|PRE|LI|UL|OL|BLOCKQUOTE|H[1-6])$/;

function first(selectors: readonly string[]): Element | undefined {
  for (const selector of selectors) {
    const found = document.querySelector(selector);
    if (found) return found;
  }
  return undefined;
}

export function findPromptBox(site: Site): HTMLElement | undefined {
  const box = first(site.promptBox);
  return box instanceof HTMLElement ? box : undefined;
}

export function isPromptBox(site: Site, target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && site.promptBox.some((s) => target.matches(s));
}

export function lastUserMessage(site: Site): string | undefined {
  for (const selector of site.userMessage) {
    const all = document.querySelectorAll(selector);
    const last = all[all.length - 1];
    if (last) return last.textContent;
  }
  return undefined;
}

export function conversationText(site: Site): string {
  return (first(site.conversation) ?? document.body).textContent;
}

// Editors keep one block per line, and a <br> breaks a line unless it only holds an
// empty block open.
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? "";
  if (node.nodeName === "BR") return node.nextSibling === null ? "" : "\n";
  const lines: string[] = [];
  let inline = "";
  for (const child of node.childNodes) {
    if (BLOCK.test(child.nodeName)) {
      if (inline.trim() !== "") lines.push(inline);
      inline = "";
      lines.push(textOf(child));
    } else {
      inline += textOf(child);
    }
  }
  if (inline.trim() !== "" || lines.length === 0) lines.push(inline);
  return lines.join("\n");
}

export function readBox(box: HTMLElement): string {
  return box instanceof HTMLTextAreaElement ? box.value : textOf(box);
}

// Resolves with the prompt box once nothing has changed in it for settleMs, so a site
// that fills the box itself after load is done before Algol reads it.
export function waitForSettledBox(
  site: Site,
  signal: AbortSignal,
  settleMs: number,
  timeoutMs: number,
): Promise<HTMLElement | undefined> {
  return new Promise((resolve) => {
    let box: HTMLElement | undefined;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const done = (result: HTMLElement | undefined) => {
      observer.disconnect();
      clearTimeout(settle);
      clearTimeout(timeout);
      resolve(result);
    };
    const restart = () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        done(box);
      }, settleMs);
    };
    const check = (records: MutationRecord[]) => {
      const current = findPromptBox(site);
      if (current === undefined) return;
      const changed = current !== box || records.some((record) => current.contains(record.target));
      box = current;
      if (changed) restart();
    };
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => {
      done(undefined);
    }, timeoutMs);
    signal.addEventListener("abort", () => {
      done(undefined);
    });
    observer.observe(document, { childList: true, subtree: true, characterData: true });
    check([]);
  });
}
