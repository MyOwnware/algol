import type { Site } from "@/sites/site";
import type { DraftMessage } from "./answer";
import { capDraft, containsDraft, isBlank, isSent } from "./draft";
import { conversationText, findPromptBox, isPromptBox, lastUserMessage, readBox } from "./page";

export const SAVE_DELAY = 500;
export const SENT_CHECK_DELAY = 500;

export interface DraftWatcher {
  onInput: (event: Event) => void;
  onMutation: () => void;
  remember: (text: string) => void;
}

// Sending clears the box, so an empty box never replaces the draft: it is deleted only
// once the site shows it as a sent message.
export function watchDrafts(
  site: Site,
  send: (message: DraftMessage) => Promise<unknown>,
  onBoxInput: () => void,
  onSent: () => void,
): DraftWatcher {
  let unsent: string | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let checkTimer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    if (unsent !== undefined) void send({ type: "saveDraft", text: unsent });
  };

  // When no user-message selector matches, the draft counts as sent once the box is empty
  // and the text shows up in the conversation. Reading the conversation is the slow part,
  // so it waits for the empty box.
  const wasSent = (draft: string) => {
    const message = lastUserMessage(site);
    if (message !== undefined) return isSent(draft, message);
    const box = findPromptBox(site);
    return (
      box !== undefined && isBlank(readBox(box)) && containsDraft(conversationText(site), draft)
    );
  };

  const checkSent = () => {
    checkTimer = undefined;
    if (unsent === undefined || !wasSent(unsent)) return;
    unsent = undefined;
    clearTimeout(saveTimer);
    void send({ type: "deleteDraft" });
    onSent();
  };

  return {
    onInput(event) {
      if (!isPromptBox(site, event.target)) return;
      onBoxInput();
      const text = readBox(event.target);
      if (isBlank(text)) return;
      unsent = capDraft(text);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, SAVE_DELAY);
    },
    onMutation() {
      if (unsent !== undefined && checkTimer === undefined) {
        checkTimer = setTimeout(checkSent, SENT_CHECK_DELAY);
      }
    },
    remember(text) {
      unsent = text;
    },
  };
}

// The messages of one page must not overlap, so a delete never finishes before the save
// that came first.
export function inOrder<T>(send: (message: T) => Promise<unknown>): (message: T) => Promise<void> {
  let last: Promise<unknown> = Promise.resolve();
  return (message) => {
    const next = last.then(() => send(message));
    last = next.catch(() => undefined);
    return next.then(() => undefined);
  };
}
