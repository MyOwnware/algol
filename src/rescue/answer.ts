import type { Message } from "@/core/messages";
import { siteForUrl } from "@/sites/site";
import type { Draft } from "./draft";
import { deleteDraft, dismissDraft, getDraft, saveDraft } from "./store";

export type DraftMessage = Exclude<Message, { type: "refresh" }>;

export interface DraftSender {
  url?: string;
  tab?: { id?: number };
}

// The service comes from the sender's page, never from the message, so a page can only
// reach the drafts typed on its own site in its own tab.
export async function answerDraft(
  message: DraftMessage,
  sender: DraftSender,
  now: number,
): Promise<Draft | undefined> {
  const site = siteForUrl(sender.url);
  const tabId = sender.tab?.id;
  if (site === undefined || tabId === undefined) return undefined;
  switch (message.type) {
    case "saveDraft":
      await saveDraft(site.service, tabId, message.text, now);
      return undefined;
    case "getDraft":
      return getDraft(site.service, tabId);
    case "dismissDraft":
      await dismissDraft(site.service, tabId);
      return undefined;
    case "deleteDraft":
      await deleteDraft(site.service, tabId);
      return undefined;
  }
}
