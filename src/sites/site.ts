import type { ServiceId } from "@/core/services";
import type { NoticePattern } from "@/signals/notice";
import { chatgpt } from "./chatgpt";
import { claude } from "./claude";
import { gemini } from "./gemini";

// Selectors are tried in order. Prefer test ids and structure over class names and
// labels, which change with redesigns and the page language. The conversation is where
// a sent prompt is looked for when no user-message selector matches.
//
// Error markers find a failed send by structure, whatever the page language; marker
// attributes are those the site sets on an element that is already on the page. Notices
// are the site's English messages, the only way to read limits and reset times. The
// answer's own words are never read for them.
export interface Site {
  service: ServiceId;
  origin: string;
  newChatUrl: string;
  promptBox: readonly string[];
  userMessage: readonly string[];
  conversation: readonly string[];
  answerText: readonly string[];
  errorMarkers: readonly string[];
  // Shown while the site retries on its own: an error only if it stays.
  recoveryMarkers: readonly string[];
  markerAttributes: readonly string[];
  notices: readonly NoticePattern[];
}

export const sites: readonly Site[] = [chatgpt, claude, gemini];

export const siteMatches = sites.map((site) => `${site.origin}/*`);

export function siteForUrl(url: string | undefined): Site | undefined {
  if (url === undefined || !URL.canParse(url)) return undefined;
  const { origin } = new URL(url);
  return sites.find((site) => site.origin === origin);
}
