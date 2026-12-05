import { t } from "@/core/i18n";
import { serviceName } from "@/core/services";
import { containsDraft } from "@/rescue/draft";
import { BOX_SETTLE, BOX_TIMEOUT, readBox, waitForSettledBox } from "@/rescue/page";
import type { Site } from "@/sites/site";
import { copyText, insertText } from "@/ui/edit";
import { showToast } from "@/ui/notify";
import type { Transfer } from "./transfer";

// Pastes a moved prompt into this page's box, never sends it, and says what happened.
// Resolves with a function that closes the notice.
export async function deliverTransfer(
  site: Site,
  parent: HTMLElement,
  transfer: Transfer,
  signal: AbortSignal,
): Promise<() => void> {
  const box = await waitForSettledBox(site, signal, BOX_SETTLE, BOX_TIMEOUT);
  if (box !== undefined && pasted(box, transfer.text)) {
    return showToast(parent, {
      title: t({ key: "movedTitle", substitutions: [serviceName(transfer.from)] }),
      detail: t({ key: "movedDetail" }),
    });
  }
  return showToast(parent, {
    title: t({ key: "pasteFailed" }),
    action: {
      label: t({ key: "copyPrompt" }),
      run: () => {
        copyText(transfer.text);
      },
    },
  });
}

// A refused insertion and an editor that dropped the text both end in the copy fallback.
function pasted(box: HTMLElement, text: string): boolean {
  try {
    insertText(box, text);
  } catch {
    return false;
  }
  return containsDraft(readBox(box), text);
}
