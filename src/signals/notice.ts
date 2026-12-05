import { parseResetTime } from "./reset";

export type SignalKind = "error" | "limit" | "warning";

// All that Algol keeps of a message on the page: never its text.
export interface PageSignal {
  kind: SignalKind;
  resetAt?: number;
  remaining?: number;
}

// A named group "remaining" captures how many messages are left.
export interface NoticePattern {
  kind: SignalKind | "ignore";
  match: RegExp;
}

// Longer texts are paragraphs, not notices.
export const MAX_NOTICE_LENGTH = 300;

// Sites mix typographic and plain quotes, dashes and dots for the same message.
export function normalizeNotice(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[∙·•–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

// The first pattern that matches decides. "ignore" means the text is known and says
// nothing about the service, such as a chat that is too long.
export function classifyNotice(
  patterns: readonly NoticePattern[],
  text: string,
  now: number,
): PageSignal | "ignore" | undefined {
  const notice = normalizeNotice(text);
  if (notice === "" || notice.length >= MAX_NOTICE_LENGTH) return undefined;
  for (const { kind, match } of patterns) {
    const found = match.exec(notice);
    if (found === null) continue;
    if (kind === "ignore") return kind;
    const signal: PageSignal = { kind };
    const resetAt = kind === "error" ? undefined : parseResetTime(notice, now);
    if (resetAt !== undefined) signal.resetAt = resetAt;
    const remaining = found.groups?.remaining;
    if (remaining !== undefined) signal.remaining = Number(remaining);
    return signal;
  }
  return undefined;
}
