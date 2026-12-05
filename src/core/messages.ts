import { browser } from "wxt/browser";
import type { Draft } from "@/rescue/draft";

export type Message =
  | { type: "refresh" }
  | { type: "saveDraft"; text: string }
  | { type: "getDraft" }
  | { type: "dismissDraft" }
  | { type: "deleteDraft" };

export interface Replies {
  refresh: undefined;
  saveDraft: undefined;
  getDraft: Draft | undefined;
  dismissDraft: undefined;
  deleteDraft: undefined;
}

const BARE_TYPES = new Set(["refresh", "getDraft", "dismissDraft", "deleteDraft"]);

export function isOwnMessage(
  message: unknown,
  sender: { id?: string },
  ownId: string,
): message is Message {
  if (sender.id !== ownId || typeof message !== "object" || message === null) return false;
  const { type, text } = message as { type?: unknown; text?: unknown };
  if (type === "saveDraft") return typeof text === "string";
  return typeof type === "string" && BARE_TYPES.has(type);
}

export async function sendMessage<M extends Message>(message: M): Promise<Replies[M["type"]]> {
  return browser.runtime.sendMessage<M, Replies[M["type"]]>(message);
}
