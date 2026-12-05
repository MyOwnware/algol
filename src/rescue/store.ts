import { storage } from "wxt/utils/storage";
import type { ServiceId } from "@/core/services";
import { sites } from "@/sites/site";
import { capDraft, sameDraft, type Draft } from "./draft";

// Session storage lives in memory and is erased when the browser closes. It keeps its
// default access level, so only extension pages and the background can read it.
function draftKey(service: ServiceId, tabId: number) {
  return `session:draft:${service}:${String(tabId)}` as const;
}

export async function saveDraft(
  service: ServiceId,
  tabId: number,
  text: string,
  now: number,
): Promise<void> {
  const capped = capDraft(text);
  // Sites put their own copy of a draft back after load, which looks like typing. Only
  // different text is a new draft, so a dismissed one stays dismissed.
  const previous = await getDraft(service, tabId);
  const dismissed =
    previous !== undefined && previous.dismissed && sameDraft(previous.text, capped);
  const draft: Draft = { text: capped, savedAt: now, dismissed };
  await storage.setItem(draftKey(service, tabId), draft);
}

export async function getDraft(service: ServiceId, tabId: number): Promise<Draft | undefined> {
  return (await storage.getItem<Draft>(draftKey(service, tabId))) ?? undefined;
}

export async function dismissDraft(service: ServiceId, tabId: number): Promise<void> {
  const draft = await getDraft(service, tabId);
  if (draft) await storage.setItem(draftKey(service, tabId), { ...draft, dismissed: true });
}

export async function deleteDraft(service: ServiceId, tabId: number): Promise<void> {
  await storage.removeItem(draftKey(service, tabId));
}

export async function deleteTabDrafts(tabId: number): Promise<void> {
  await storage.removeItems(sites.map((site) => draftKey(site.service, tabId)));
}
