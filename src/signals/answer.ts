import type { Message } from "@/core/messages";
import { settingsItem } from "@/core/settings";
import { siteForUrl } from "@/sites/site";
import { activeSignals, afterAnswer, pageSignalsItem, withSignal, type PageSignals } from "./store";

export type SignalMessage = Extract<Message, { type: "pageSignal" | "answered" }>;

// The service comes from the sender's page, never from the message, so a page can only
// report about its own site. Returns the signals as stored, or undefined when ignored,
// as a signal is while the user has turned detection off.
export async function answerSignal(
  message: SignalMessage,
  sender: { url?: string; tab?: { id?: number } },
  now: number,
): Promise<PageSignals | undefined> {
  const site = siteForUrl(sender.url);
  if (site === undefined || sender.tab?.id === undefined) return undefined;
  if (message.type === "pageSignal" && !(await settingsItem.getValue()).detection) return undefined;
  const signals = await pageSignalsItem.getValue();
  const next =
    message.type === "pageSignal"
      ? withSignal(signals, site.service, message.signal, now)
      : afterAnswer(signals, site.service, now);
  await pageSignalsItem.setValue(next);
  return next;
}

// Drops what has run out, writing only on a change so that pages are not woken for nothing.
export async function expireSignals(now: number): Promise<PageSignals> {
  const signals = await pageSignalsItem.getValue();
  const active = activeSignals(signals, now);
  if (JSON.stringify(active) !== JSON.stringify(signals)) await pageSignalsItem.setValue(active);
  return active;
}
