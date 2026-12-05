import type { Notice, PromptReply } from "@/core/messages";
import { settingsItem } from "@/core/settings";
import { capDraft, isBlank } from "@/rescue/draft";
import { getDraft } from "@/rescue/store";
import { siteForUrl } from "@/sites/site";
import { statusCacheItem } from "@/status/cache";
import { chooseTarget } from "./target";
import { claimTransfer, saveTransfer, TRANSFER_LIFETIME, type Transfer } from "./transfer";

export const SWITCH_COMMAND = "switch-prompt";

export interface SourceTab {
  id: number;
  index: number;
}

export interface SwitchActions {
  // Undefined when the tab has no Algol content script: it is not a supported chat page.
  readPrompt: (tabId: number) => Promise<PromptReply | undefined>;
  openBlankTab: (index: number) => Promise<number>;
  loadTab: (tabId: number, url: string) => Promise<void>;
  notify: (tabId: number, notice: Notice) => Promise<void>;
  expireTransfer: (tabId: number, when: number) => Promise<void>;
}

// The prompt is pasted into a new tab next to the source and never sent: the text goes
// through session storage, never through the URL, which would keep it in the history and
// send it to the site's servers.
export async function switchPrompt(
  source: SourceTab,
  actions: SwitchActions,
  now: number,
): Promise<void> {
  const prompt = await actions.readPrompt(source.id);
  if (prompt === undefined) return;
  const text = isBlank(prompt.text)
    ? ((await getDraft(prompt.service, source.id))?.text ?? "")
    : prompt.text;
  if (isBlank(text)) {
    await actions.notify(source.id, "nothingToMove");
    return;
  }
  const [settings, cache] = await Promise.all([
    settingsItem.getValue(),
    statusCacheItem.getValue(),
  ]);
  const target = chooseTarget(prompt.service, settings.pinned, cache);
  if (target === undefined) {
    await actions.notify(source.id, "noTarget");
    return;
  }
  // The tab exists, and the transfer is saved under its id, before the target page loads:
  // its content script cannot ask before there is something to claim.
  const tabId = await actions.openBlankTab(source.index + 1);
  await saveTransfer(tabId, { text: capDraft(text), from: prompt.service, createdAt: now });
  await actions.expireTransfer(tabId, now + TRANSFER_LIFETIME);
  await actions.loadTab(tabId, target.newChatUrl);
}

export function tabForCommand(
  command: string,
  tab: { id?: number; index: number } | undefined,
): SourceTab | undefined {
  if (command !== SWITCH_COMMAND || tab?.id === undefined) return undefined;
  return { id: tab.id, index: tab.index };
}

export interface SwitchSender {
  url?: string;
  tab?: { id?: number; index: number };
}

// Only Algol's content script on a chat page can start a switch or claim a transfer, and
// a transfer can only be claimed by the tab it was made for.
export async function answerSwitch(
  message: { type: "switch" } | { type: "claimTransfer" },
  sender: SwitchSender,
  actions: SwitchActions,
  now: number,
): Promise<Transfer | undefined> {
  const tab = sender.tab;
  if (siteForUrl(sender.url) === undefined || tab?.id === undefined) return undefined;
  if (message.type === "claimTransfer") return claimTransfer(tab.id, now);
  await switchPrompt({ id: tab.id, index: tab.index }, actions, now);
  return undefined;
}
