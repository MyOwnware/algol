import type { ServiceId } from "@/core/services";
import { chatgpt } from "./chatgpt";
import { claude } from "./claude";
import { gemini } from "./gemini";

// Selectors are tried in order. Prefer test ids and structure over class names and
// labels, which change with redesigns and the page language. The conversation is where
// a sent prompt is looked for when no user-message selector matches.
export interface Site {
  service: ServiceId;
  origin: string;
  newChatUrl: string;
  promptBox: readonly string[];
  userMessage: readonly string[];
  conversation: readonly string[];
}

export const sites: readonly Site[] = [chatgpt, claude, gemini];

export const siteMatches = sites.map((site) => `${site.origin}/*`);

export function siteForUrl(url: string | undefined): Site | undefined {
  if (url === undefined || !URL.canParse(url)) return undefined;
  const { origin } = new URL(url);
  return sites.find((site) => site.origin === origin);
}
