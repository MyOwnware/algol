import { browser } from "wxt/browser";

export interface RefreshMessage {
  type: "refresh";
}

export type Message = RefreshMessage;

export function isOwnMessage(
  message: unknown,
  sender: { id?: string },
  ownId: string,
): message is Message {
  return (
    sender.id === ownId &&
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === "refresh"
  );
}

export async function sendMessage(message: Message): Promise<void> {
  await browser.runtime.sendMessage(message);
}
