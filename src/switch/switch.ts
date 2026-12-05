import type { Notice, PromptReply } from "@/core/messages";
import type { ServiceId } from "@/core/services";
import { settingsItem } from "@/core/settings";
import { capDraft, isBlank } from "@/rescue/draft";
import { getDraft } from "@/rescue/store";
import { pageSignalsItem } from "@/signals/store";
import { limitedServices, withPageErrors } from "@/signals/view";
import { siteForUrl } from "@/sites/site";
import { statusCacheItem } from "@/status/cache";
import { chooseTarget, switchCandidates } from "./target";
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

// The text in the tab's prompt box, else the tab's saved draft, capped like a draft.
// Undefined when the tab is not a supported chat page.
export async function promptOf(
  tabId: number,
  actions: Pick<SwitchActions, "readPrompt">,
): Promise<PromptReply | undefined> {
  const prompt = await actions.readPrompt(tabId);
  if (prompt === undefined) return undefined;
  const text = isBlank(prompt.text)
    ? ((await getDraft(prompt.service, tabId))?.text ?? "")
    : prompt.text;
  return { service: prompt.service, text: capDraft(text) };
}

// The prompt is pasted into a new tab next to the source and never sent: the text goes
// through session storage, never through the URL, which would keep it in the history and
// send it to the site's servers. Without a chosen target, the best candidate takes it.
export async function switchPrompt(
  source: SourceTab,
  actions: SwitchActions,
  now: number,
  chosen?: ServiceId,
): Promise<void> {
  const prompt = await promptOf(source.id, actions);
  if (prompt === undefined) return;
  const { service, text } = prompt;
  if (isBlank(text)) {
    await actions.notify(source.id, "nothingToMove");
    return;
  }
  const [settings, feeds, signals] = await Promise.all([
    settingsItem.getValue(),
    statusCacheItem.getValue(),
    pageSignalsItem.getValue(),
  ]);
  const cache = withPageErrors(feeds, signals, now);
  const limited = limitedServices(signals, now);
  const target =
    chosen === undefined
      ? chooseTarget(service, settings.pinned, cache, limited)
      : switchCandidates(service, settings.pinned, cache, limited).find(
          (site) => site.service === chosen,
        );
  if (target === undefined) {
    await actions.notify(source.id, "noTarget");
    return;
  }
  // The tab exists, and the transfer is saved under its id, before the target page loads:
  // its content script cannot ask before there is something to claim.
  const tabId = await actions.openBlankTab(source.index + 1);
  await saveTransfer(tabId, { text, from: service, createdAt: now });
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

export type PopupMessage =
  | { type: "readTab"; tabId: number }
  | { type: "switchTab"; tabId: number; index: number; target: ServiceId };

// Only Algol's own pages, such as the popup, may read or move another tab's prompt; a
// content script, which always has a tab, may not.
export async function answerPopup(
  message: PopupMessage,
  sender: { url?: string; tab?: unknown },
  extensionUrl: string,
  actions: SwitchActions,
  now: number,
): Promise<PromptReply | undefined> {
  if (sender.tab !== undefined || !sender.url?.startsWith(extensionUrl)) return undefined;
  if (message.type === "readTab") return promptOf(message.tabId, actions);
  const source = { id: message.tabId, index: message.index };
  await switchPrompt(source, actions, now, message.target);
  return undefined;
}
