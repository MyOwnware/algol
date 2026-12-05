import { browser } from "wxt/browser";
import type { ServiceId } from "@/core/services";
import { sites } from "@/sites/site";
import type { Draft } from "@/rescue/draft";
import type { Transfer } from "@/switch/transfer";

// Messages to the background.
export type Message =
  | { type: "refresh" }
  | { type: "saveDraft"; text: string }
  | { type: "getDraft" }
  | { type: "deleteDraft" }
  | { type: "switch" }
  | { type: "claimTransfer" };

export interface Replies {
  refresh: undefined;
  saveDraft: undefined;
  getDraft: Draft | undefined;
  deleteDraft: undefined;
  switch: undefined;
  claimTransfer: Transfer | undefined;
}

const BARE_TYPES = new Set(["refresh", "getDraft", "deleteDraft", "switch", "claimTransfer"]);

// Messages from the background to the content script of one tab.
export type Notice = "nothingToMove" | "noTarget";

export type TabMessage = { type: "readPrompt" } | { type: "notice"; notice: Notice };

export interface PromptReply {
  service: ServiceId;
  text: string;
}

const NOTICES = new Set(["nothingToMove", "noTarget"]);
const SITE_SERVICES = new Set<string>(sites.map((site) => site.service));

export function isTabMessage(
  message: unknown,
  sender: { id?: string },
  ownId: string,
): message is TabMessage {
  if (sender.id !== ownId || typeof message !== "object" || message === null) return false;
  const { type, notice } = message as { type?: unknown; notice?: unknown };
  if (type === "notice") return typeof notice === "string" && NOTICES.has(notice);
  return type === "readPrompt";
}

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

// Chrome delivers a reply of undefined as null.
export async function sendMessage<M extends Message>(message: M): Promise<Replies[M["type"]]> {
  const reply = await browser.runtime.sendMessage<M, Replies[M["type"]] | null>(message);
  return reply ?? undefined;
}

export function isPromptReply(value: unknown): value is PromptReply {
  if (typeof value !== "object" || value === null) return false;
  const { service, text } = value as { service?: unknown; text?: unknown };
  return typeof text === "string" && typeof service === "string" && SITE_SERVICES.has(service);
}
