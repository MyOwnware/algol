import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";
import { t } from "@/core/i18n";
import { isTabMessage, sendMessage, type PromptReply } from "@/core/messages";
import { settingsItem, type Settings } from "@/core/settings";
import type { DraftMessage } from "@/rescue/answer";
import { findPromptBox, readBox } from "@/rescue/page";
import { offerRestore } from "@/rescue/restore";
import { inOrder, watchDrafts } from "@/rescue/watch";
import { watchSignals, type SignalWatcher } from "@/signals/watch";
import { siteForUrl, siteMatches } from "@/sites/site";
import { deliverTransfer } from "@/switch/deliver";
import { watchPill } from "@/switch/watch";
import { createDock } from "@/ui/dock";
import { showToast } from "@/ui/notify";

export default defineContentScript({
  matches: siteMatches,
  allFrames: false,
  runAt: "document_idle",
  async main(ctx) {
    const site = siteForUrl(location.href);
    if (site === undefined) return;
    // Nothing waits for the settings before the watchers start, or early typing would be lost.
    let settings = settingsItem.getValue();
    // With prompt rescue off, what the user types never leaves the page.
    const send = inOrder(async (message: DraftMessage) => {
      const { rescue } = await settings;
      if (ctx.isInvalid || (message.type === "saveDraft" && !rescue)) return;
      await sendMessage(message);
    });

    let signals: SignalWatcher | undefined;
    const followDetection = ({ detection }: Settings) => {
      if (detection && signals === undefined) {
        signals = watchSignals(
          site,
          (message) => {
            if (!ctx.isInvalid) void sendMessage(message);
          },
          Date.now,
        );
      } else if (!detection && signals !== undefined) {
        signals.stop();
        signals = undefined;
      }
    };
    void settings.then(followDetection);
    const unwatchSettings = settingsItem.watch((next) => {
      settings = Promise.resolve(next);
      followDetection(next);
    });
    // Typing a new prompt answers any notice: the typing becomes the draft.
    const toast: { close?: () => void } = {};
    const watcher = watchDrafts(
      site,
      send,
      () => {
        toast.close?.();
      },
      () => {
        signals?.expectAnswer();
      },
    );
    // Listening on the document survives the sites replacing the prompt box.
    ctx.addEventListener(document, "input", watcher.onInput, { capture: true });
    const dock = createDock(site);
    const stopPill = watchPill(site, dock.element, () => void sendMessage({ type: "switch" }));
    const observer = new MutationObserver(() => {
      watcher.onMutation();
      dock.place();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Synchronous replies: they need no `return true`.
    const onMessage = (message: unknown, sender: { id?: string }, reply: (r: unknown) => void) => {
      if (!isTabMessage(message, sender, browser.runtime.id)) return false;
      if (message.type === "readPrompt") {
        const box = findPromptBox(site);
        const prompt: PromptReply = { service: site.service, text: box ? readBox(box) : "" };
        reply(prompt);
      } else {
        toast.close = showToast(dock.element, { title: t({ key: message.notice }) });
      }
      return false;
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => {
      observer.disconnect();
      signals?.stop();
      unwatchSettings();
      stopPill();
      dock.stop();
      browser.runtime.onMessage.removeListener(onMessage);
    });

    const transfer = await sendMessage({ type: "claimTransfer" });
    if (transfer !== undefined) {
      toast.close = await deliverTransfer(site, dock.element, transfer, ctx.signal);
      return;
    }
    const draft = await sendMessage({ type: "getDraft" });
    if (draft === undefined) return;
    watcher.remember(draft.text);
    toast.close = await offerRestore(
      site,
      dock.element,
      draft,
      ctx.signal,
      () => void send({ type: "deleteDraft" }),
      Date.now,
    );
  },
});
