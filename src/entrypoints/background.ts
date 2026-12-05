import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { isOwnMessage } from "@/core/messages";
import { settingsItem } from "@/core/settings";
import { answerDraft } from "@/rescue/answer";
import { deleteTabDrafts } from "@/rescue/store";
import type { Badge } from "@/status/badge";
import { refreshStatus } from "@/status/refresh";

const ALARM = "status-poll";

export default defineBackground({
  main() {
    browser.runtime.onInstalled.addListener(() => void start());
    browser.runtime.onStartup.addListener(() => void start());
    // sendResponse with `return true` also works in Chrome versions before 148, which ignore a returned promise.
    browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!isOwnMessage(message, sender, browser.runtime.id)) return false;
      if (message.type === "refresh") {
        void refresh().finally(() => {
          sendResponse();
        });
      } else {
        void answerDraft(message, sender, Date.now()).then(sendResponse);
      }
      return true;
    });
    // Needs no "tabs" permission: the event carries only the tab id.
    browser.tabs.onRemoved.addListener((tabId) => void deleteTabDrafts(tabId));
    browser.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === ALARM) void refresh();
    });
  },
});

async function start(): Promise<void> {
  const { refreshMinutes } = await settingsItem.getValue();
  await browser.alarms.create(ALARM, { periodInMinutes: refreshMinutes });
  await refresh();
}

async function refresh(): Promise<void> {
  if (!navigator.onLine) return;
  await showBadge(await refreshStatus(Date.now()));
}

async function showBadge({ text, color, title }: Badge): Promise<void> {
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color }),
    browser.action.setTitle({ title }),
  ]);
}
