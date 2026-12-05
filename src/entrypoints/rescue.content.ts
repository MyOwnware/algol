import { defineContentScript } from "wxt/utils/define-content-script";
import { sendMessage } from "@/core/messages";
import type { DraftMessage } from "@/rescue/answer";
import { shouldOffer } from "@/rescue/draft";
import { insertText } from "@/rescue/insert";
import { findPromptBox, readBox, waitForSettledBox } from "@/rescue/page";
import { showRestoreToast } from "@/rescue/toast";
import { inOrder, watchDrafts } from "@/rescue/watch";
import { siteForUrl, siteMatches } from "@/sites/site";

const BOX_SETTLE = 1_000;
const BOX_TIMEOUT = 15_000;

export default defineContentScript({
  matches: siteMatches,
  allFrames: false,
  runAt: "document_idle",
  async main(ctx) {
    const site = siteForUrl(location.href);
    if (site === undefined) return;
    const send = inOrder(async (message: DraftMessage) => {
      if (!ctx.isInvalid) await sendMessage(message);
    });

    // Typing a new prompt answers the toast: the typing becomes the draft.
    const toast: { close?: () => void } = {};
    const watcher = watchDrafts(site, send, () => {
      toast.close?.();
    });
    // Listening on the document survives the sites replacing the prompt box.
    ctx.addEventListener(document, "input", watcher.onInput, { capture: true });
    const observer = new MutationObserver(watcher.onMutation);
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onInvalidated(() => {
      observer.disconnect();
    });

    const draft = await sendMessage({ type: "getDraft" });
    if (draft === undefined) return;
    watcher.remember(draft.text);
    const box = await waitForSettledBox(site, ctx.signal, BOX_SETTLE, BOX_TIMEOUT);
    if (box === undefined || !shouldOffer(draft, readBox(box))) return;
    toast.close = showRestoreToast(draft, Date.now(), {
      onRestore: () => {
        const target = findPromptBox(site);
        if (target) insertText(target, draft.text);
      },
      onDismiss: () => void send({ type: "deleteDraft" }),
    });
  },
});
