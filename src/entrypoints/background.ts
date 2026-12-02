import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { settingsItem } from "@/core/settings";
import type { Badge } from "@/status/badge";
import { refreshStatus } from "@/status/refresh";

const ALARM = "status-poll";

export default defineBackground({
  main() {
    browser.runtime.onInstalled.addListener(() => void start());
    browser.runtime.onStartup.addListener(() => void start());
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
