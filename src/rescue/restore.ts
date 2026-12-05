import { t } from "@/core/i18n";
import { formatAgo } from "@/core/time";
import type { Site } from "@/sites/site";
import { insertText } from "@/ui/edit";
import { showToast } from "@/ui/notify";
import { shouldOffer, type Draft } from "./draft";
import { BOX_SETTLE, BOX_TIMEOUT, findPromptBox, readBox, waitForSettledBox } from "./page";

// Offers the draft once the prompt box has settled, unless the site restored it itself.
// Resolves with a function that closes the offer, or undefined when nothing is offered.
export async function offerRestore(
  site: Site,
  parent: HTMLElement,
  draft: Draft,
  signal: AbortSignal,
  onDismiss: () => void,
  now: () => number,
): Promise<(() => void) | undefined> {
  const box = await waitForSettledBox(site, signal, BOX_SETTLE, BOX_TIMEOUT);
  if (box === undefined || !shouldOffer(draft, readBox(box))) return undefined;
  const count = draft.text.length.toLocaleString();
  const ago = t(formatAgo(now() - draft.savedAt));
  return showToast(parent, {
    title: t({ key: "rescueTitle" }),
    detail: t({ key: "rescueDetail", substitutions: [count, ago] }),
    action: {
      label: t({ key: "rescueRestore" }),
      run: () => {
        const target = findPromptBox(site);
        if (target) insertText(target, draft.text);
      },
    },
    onDismiss,
  });
}
