import { storage } from "wxt/utils/storage";
import type { ServiceId } from "@/core/services";

export const TRANSFER_LIFETIME = 60_000;

export interface Transfer {
  text: string;
  from: ServiceId;
  createdAt: number;
}

const ALARM_PREFIX = "transfer:";

// Kept in session storage, in memory only, under the id of the tab Algol opened for it.
function transferKey(tabId: number) {
  return `session:transfer:${String(tabId)}` as const;
}

export function transferAlarm(tabId: number): string {
  return `${ALARM_PREFIX}${String(tabId)}`;
}

export function transferAlarmTab(name: string): number | undefined {
  const id = name.startsWith(ALARM_PREFIX) ? name.slice(ALARM_PREFIX.length) : "";
  return /^\d+$/.test(id) ? Number(id) : undefined;
}

export async function saveTransfer(tabId: number, transfer: Transfer): Promise<void> {
  await storage.setItem(transferKey(tabId), transfer);
}

// A transfer can be claimed once, by its own tab, while it is fresh.
export async function claimTransfer(tabId: number, now: number): Promise<Transfer | undefined> {
  const transfer = await storage.getItem<Transfer>(transferKey(tabId));
  if (transfer === null) return undefined;
  await deleteTransfer(tabId);
  return now - transfer.createdAt < TRANSFER_LIFETIME ? transfer : undefined;
}

export async function deleteTransfer(tabId: number): Promise<void> {
  await storage.removeItem(transferKey(tabId));
}
