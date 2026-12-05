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

// Sites lay text out in their own blocks, so comparisons ignore whitespace.
function compact(text: string): string {
  return text.replace(/\s+/g, "");
}

// A sent prompt can follow a label, so the message only has to end with the draft.
export function isSent(draft: string, message: string): boolean {
  return !isBlank(draft) && compact(message).endsWith(compact(draft));
}

export function containsDraft(text: string, draft: string): boolean {
  return !isBlank(draft) && compact(text).includes(compact(draft));
}

export function sameDraft(a: string, b: string): boolean {
  return compact(a) === compact(b);
}

// Restoring replaces the box, so it is offered unless the box already holds the draft,
// for example after the site restored its own copy.
export function shouldOffer(draft: Draft | undefined, boxText: string): draft is Draft {
  return (
    draft !== undefined &&
    !draft.dismissed &&
    !isBlank(draft.text) &&
    !containsDraft(boxText, draft.text)
  );
}
