import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { limitAlarmService, planLimitAlarms } from "@/alerts/limits";
import { alertNotification, alertTarget, type AlertKind } from "@/alerts/notification";
import { outageAlerts } from "@/alerts/outage";
import { toldItem } from "@/alerts/store";
import { t } from "@/core/i18n";
import { isOwnMessage, isPromptReply, type TabMessage } from "@/core/messages";
import { DEFAULT_SETTINGS, settingsItem, type Settings } from "@/core/settings";
import { answerDraft } from "@/rescue/answer";
import { deleteAllDrafts, deleteTabDrafts } from "@/rescue/store";
import { settingsEffects } from "@/settings/effects";
import { answerSignal, expireSignals } from "@/signals/answer";
import { nextExpiry, pageSignalsItem, type PageSignals } from "@/signals/store";
import type { Badge } from "@/status/badge";
import { statusCacheItem, type StatusCache } from "@/status/cache";
import { currentBadge, refreshStatus } from "@/status/refresh";
import {
  answerPopup,
  answerSwitch,
  switchPrompt,
  tabForCommand,
  type SwitchActions,
} from "@/switch/switch";
import { deleteTransfer, transferAlarm, transferAlarmTab } from "@/switch/transfer";
import { shouldWelcome, welcomedItem } from "@/welcome/first-run";
import type { ServiceId } from "@/core/services";

const ALARM = "status-poll";
const SIGNALS_ALARM = "page-signals";

export default defineBackground({
  main() {
    browser.runtime.onInstalled.addListener(({ reason }) => {
      void start();
      void welcome(reason);
    });
    browser.runtime.onStartup.addListener(() => void start());
    // sendResponse with `return true` also works in Chrome versions before 148, which ignore a returned promise.
    browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!isOwnMessage(message, sender, browser.runtime.id)) return false;
      if (message.type === "refresh") {
        void refresh().finally(() => {
          sendResponse();
        });
      } else if (message.type === "switch" || message.type === "claimTransfer") {
        void answerSwitch(message, sender, switchActions, Date.now()).then(sendResponse);
      } else if (message.type === "readTab" || message.type === "switchTab") {
        const extensionUrl = browser.runtime.getURL("/");
        void answerPopup(message, sender, extensionUrl, switchActions, Date.now()).then(
          sendResponse,
        );
      } else if (message.type === "resetAll") {
        void resetAll().finally(() => {
          sendResponse();
        });
      } else if (message.type === "pageSignal" || message.type === "answered") {
        void answerSignal(message, sender, Date.now())
          .then((signals) => signals && showSignals(signals))
          .finally(() => {
            sendResponse();
          });
      } else {
        void answerDraft(message, sender, Date.now()).then(sendResponse);
      }
      return true;
    });
    browser.commands.onCommand.addListener((command, tab) => {
      const source = tabForCommand(command, tab);
      if (source) void switchPrompt(source, switchActions, Date.now());
    });
    // Needs no "tabs" permission: the event carries only the tab id.
    browser.tabs.onRemoved.addListener((tabId) => {
      void deleteTabDrafts(tabId);
      void deleteTransfer(tabId);
    });
    settingsItem.watch((after, before) => void applySettings(before, after));
    listenToAlertClicks();
    // The notifications API exists only while its optional permission is granted.
    browser.permissions.onAdded.addListener(listenToAlertClicks);
    browser.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === ALARM) void refresh();
      if (alarm.name === SIGNALS_ALARM) void expireSignals(Date.now()).then(showSignals);
      const transferTab = transferAlarmTab(alarm.name);
      if (transferTab !== undefined) void deleteTransfer(transferTab);
      const limitService = limitAlarmService(alarm.name);
      if (limitService !== undefined) void notifyLimitReset(limitService);
    });
  },
});

// Only a new install: an update or a reload of the extension opens nothing.
async function welcome(reason: string): Promise<void> {
  if (!shouldWelcome(reason, await welcomedItem.getValue())) return;
  await welcomedItem.setValue(true);
  await browser.tabs.create({ url: browser.runtime.getURL("/welcome.html") });
}

async function start(): Promise<void> {
  const { refreshMinutes } = await settingsItem.getValue();
  await browser.alarms.create(ALARM, { periodInMinutes: refreshMinutes });
  await refresh();
}

// Settings take effect at once: the options page only writes them.
async function applySettings(before: Settings, after: Settings): Promise<void> {
  const { alarmMinutes, badge, deleteDrafts, clearSignals } = settingsEffects(before, after);
  if (alarmMinutes !== undefined) {
    await browser.alarms.create(ALARM, { periodInMinutes: alarmMinutes });
  }
  if (deleteDrafts) await deleteAllDrafts();
  if (clearSignals) {
    await pageSignalsItem.setValue({});
    await showSignals({});
  } else if (badge) {
    await showBadge(await currentBadge(Date.now()));
  }
}

// Everything Algol keeps goes, and it starts again as on a fresh install.
async function resetAll(): Promise<void> {
  await Promise.all([browser.storage.local.clear(), browser.storage.session.clear()]);
  await browser.alarms.clearAll();
  await settingsItem.setValue({ ...DEFAULT_SETTINGS });
  await start();
}

async function refresh(): Promise<void> {
  if (!navigator.onLine) return;
  const before = await statusCacheItem.getValue();
  await showBadge(await refreshStatus(Date.now()));
  await notifyOutages(before);
}

async function notifyOutages(before: StatusCache): Promise<void> {
  if (!(await canNotify())) return;
  const [after, settings, told] = await Promise.all([
    statusCacheItem.getValue(),
    settingsItem.getValue(),
    toldItem.getValue(),
  ]);
  const decision = outageAlerts(before, after, settings, told, Date.now());
  await toldItem.setValue(decision.told);
  await Promise.all(decision.alerts.map(({ service, kind }) => showAlert(service, kind)));
}

async function notifyLimitReset(service: ServiceId): Promise<void> {
  const { limitAlerts } = await settingsItem.getValue();
  if (limitAlerts && (await canNotify())) await showAlert(service, "limit");
}

async function canNotify(): Promise<boolean> {
  return browser.permissions.contains({ permissions: ["notifications"] });
}

async function showAlert(service: ServiceId, kind: AlertKind): Promise<void> {
  const { id, title, message } = alertNotification(service, kind);
  await browser.notifications.create(id, {
    type: "basic",
    iconUrl: browser.runtime.getURL("/icon/128.png"),
    title: t(title),
    message: t(message),
  });
}

function listenToAlertClicks(): void {
  const notifications = browser.notifications as typeof browser.notifications | undefined;
  if (notifications === undefined || notifications.onClicked.hasListener(openAlert)) return;
  notifications.onClicked.addListener(openAlert);
}

function openAlert(id: string): void {
  const url = alertTarget(id);
  if (url !== undefined) void browser.tabs.create({ url });
  void browser.notifications.clear(id);
}

// The badge follows what chat pages report, and changes again when that runs out.
async function showSignals(signals: PageSignals): Promise<void> {
  await showBadge(await currentBadge(Date.now()));
  await scheduleLimitAlarms(signals);
  const when = nextExpiry(signals);
  if (when === undefined) await browser.alarms.clear(SIGNALS_ALARM);
  else await browser.alarms.create(SIGNALS_ALARM, { when });
}

async function scheduleLimitAlarms(signals: PageSignals): Promise<void> {
  const plan = planLimitAlarms(signals, await browser.alarms.getAll(), Date.now());
  await Promise.all([
    ...plan.create.map(({ name, scheduledTime }) =>
      browser.alarms.create(name, { when: scheduledTime }),
    ),
    ...plan.clear.map((name) => browser.alarms.clear(name)),
  ]);
}

async function showBadge({ text, color, title }: Badge): Promise<void> {
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color }),
    browser.action.setTitle({ title }),
  ]);
}

// None of these needs the "tabs" permission: Algol talks only to its own content script
// and opens a tab without reading any tab's address.
const switchActions: SwitchActions = {
  async readPrompt(tabId) {
    const message: TabMessage = { type: "readPrompt" };
    // A tab without Algol's content script is not a supported chat page: nothing to move.
    const reply: unknown = await browser.tabs.sendMessage(tabId, message).catch(() => undefined);
    return isPromptReply(reply) ? reply : undefined;
  },
  async openBlankTab(index) {
    const tab = await browser.tabs.create({ url: "about:blank", index });
    if (tab.id === undefined) throw new Error("The new tab has no id");
    return tab.id;
  },
  async loadTab(tabId, url) {
    await browser.tabs.update(tabId, { url });
  },
  async notify(tabId, notice) {
    const message: TabMessage = { type: "notice", notice };
    await browser.tabs.sendMessage(tabId, message);
  },
  async expireTransfer(tabId, when) {
    await browser.alarms.create(transferAlarm(tabId), { when });
  },
};
