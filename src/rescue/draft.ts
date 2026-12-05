export const MAX_DRAFT_LENGTH = 100_000;

export interface Draft {
  text: string;
  savedAt: number;
  dismissed: boolean;
}

export function capDraft(text: string): string {
  return text.slice(0, MAX_DRAFT_LENGTH);
}

export function isBlank(text: string): boolean {
  return text.trim() === "";
}

// Sites render a sent prompt as their own blocks, sometimes after a label, so whitespace
// is ignored and the message only has to end with the draft.
export function isSent(draft: string, message: string): boolean {
  const compact = (text: string) => text.replace(/\s+/g, "");
  return !isBlank(draft) && compact(message).endsWith(compact(draft));
}

export function shouldOffer(draft: Draft | undefined, boxText: string): draft is Draft {
  return draft !== undefined && !draft.dismissed && isBlank(boxText);
}
