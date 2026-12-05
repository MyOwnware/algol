import type { Site } from "@/sites/site";
import type { DraftMessage } from "./answer";
import { capDraft, isBlank, isSent } from "./draft";
import { isPromptBox, lastUserMessage, readBox } from "./page";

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
): DraftWatcher {
  let unsent: string | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let checkTimer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    if (unsent !== undefined) void send({ type: "saveDraft", text: unsent });
  };

  const checkSent = () => {
    checkTimer = undefined;
    const message = lastUserMessage(site);
    if (unsent === undefined || message === undefined || !isSent(unsent, message)) return;
    unsent = undefined;
    clearTimeout(saveTimer);
    void send({ type: "deleteDraft" });
  };

  return {
    onInput(event) {
      if (!isPromptBox(site, event.target)) return;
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
