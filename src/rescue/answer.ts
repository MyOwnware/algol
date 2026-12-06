import type { Message } from "@/core/messages";
import { settingsItem } from "@/core/settings";
import { siteForUrl } from "@/sites/site";
import type { Draft } from "./draft";
import { deleteDraft, getDraft, saveDraft } from "./store";

export type DraftMessage = Extract<Message, { type: "saveDraft" | "getDraft" | "deleteDraft" }>;

export interface DraftSender {
  url?: string;
  tab?: { id?: number };
}

// The service comes from the sender's page, never from the message, so a page can only
// reach the drafts typed on its own site in its own tab. Nothing is saved while the user
// has turned prompt rescue off.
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
      if ((await settingsItem.getValue()).rescue) {
        await saveDraft(site.service, tabId, message.text, now);
      }
      return undefined;
    case "getDraft":
      return getDraft(site.service, tabId);
    case "deleteDraft":
      await deleteDraft(site.service, tabId);
      return undefined;
  }
}
