import { browser } from "wxt/browser";
import type messages from "../../public/_locales/en/messages.json";

export type MessageKey = keyof typeof messages;

export interface Text {
  key: MessageKey;
  substitutions?: string[];
}

// The generated getMessage overloads take one literal key each, so a key union needs this cast.
type I18n = { getMessage(key: MessageKey, substitutions?: string[]): string };

export function t({ key, substitutions }: Text): string {
  return (browser.i18n as I18n).getMessage(key, substitutions);
}
