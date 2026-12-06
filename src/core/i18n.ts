import { browser } from "wxt/browser";
import type messages from "../../public/_locales/en/messages.json";

export type MessageKey = keyof typeof messages;

// A substitution can be a text of its own, such as "3 min ago" inside a sentence.
export interface Text {
  key: MessageKey;
  substitutions?: (string | Text)[];
}

// The generated getMessage overloads take one literal key each, so a key union needs this cast.
type I18n = { getMessage(key: MessageKey, substitutions?: string[]): string };

export function t({ key, substitutions }: Text): string {
  const parts = substitutions?.map((part) => (typeof part === "string" ? part : t(part)));
  return (browser.i18n as I18n).getMessage(key, parts);
}
