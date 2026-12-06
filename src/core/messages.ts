import { browser } from "wxt/browser";
import type { ServiceId } from "@/core/services";
import { sites } from "@/sites/site";
import type { Draft } from "@/rescue/draft";
import type { PageSignal } from "@/signals/notice";
import type { Transfer } from "@/switch/transfer";

// Messages to the background.
export type Message =
  | { type: "refresh" }
  | { type: "saveDraft"; text: string }
  | { type: "getDraft" }
  | { type: "deleteDraft" }
  | { type: "switch" }
  | { type: "claimTransfer" }
  | { type: "readTab"; tabId: number }
  | { type: "switchTab"; tabId: number; index: number; target: ServiceId }
  | { type: "pageSignal"; signal: PageSignal }
  | { type: "answered" }
  | { type: "resetAll" };

export interface Replies {
  refresh: undefined;
  saveDraft: undefined;
  getDraft: Draft | undefined;
  deleteDraft: undefined;
  switch: undefined;
  claimTransfer: Transfer | undefined;
  readTab: PromptReply | undefined;
  switchTab: undefined;
  pageSignal: undefined;
  answered: undefined;
  resetAll: undefined;
}

const BARE_TYPES = new Set([
  "refresh",
  "getDraft",
  "deleteDraft",
  "switch",
  "claimTransfer",
  "answered",
  "resetAll",
]);
const SIGNAL_KINDS = new Set(["error", "limit", "warning"]);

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
  const { type, text, tabId, index, target, signal } = message as Record<string, unknown>;
  if (type === "saveDraft") return typeof text === "string";
  if (type === "pageSignal") return isPageSignal(signal);
  if (type === "readTab") return Number.isInteger(tabId);
  if (type === "switchTab") {
    const isSite = typeof target === "string" && SITE_SERVICES.has(target);
    return Number.isInteger(tabId) && Number.isInteger(index) && isSite;
  }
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

// Exactly the three fields Algol keeps: anything else, such as page text, is refused.
function isPageSignal(value: unknown): value is PageSignal {
  if (typeof value !== "object" || value === null) return false;
  const { kind, resetAt, remaining, ...rest } = value as Record<string, unknown>;
  const timeOk = resetAt === undefined || (typeof resetAt === "number" && Number.isFinite(resetAt));
  const countOk =
    remaining === undefined || (Number.isInteger(remaining) && Number(remaining) >= 0);
  const known = typeof kind === "string" && SIGNAL_KINDS.has(kind);
  return known && timeOk && countOk && Object.keys(rest).length === 0;
}
