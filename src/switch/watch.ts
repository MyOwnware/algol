import type { Status } from "@/core/status";
import { settingsItem } from "@/core/settings";
import type { Site } from "@/sites/site";
import { statusCacheItem } from "@/status/cache";
import { showPill, type PillHandle } from "./mount";
import { hasProblem, pillTarget, stillHidden } from "./target";

export interface PillWatcher {
  place: () => void;
  stop: () => void;
}

// Shows the pill while the site's official status is slow or down and another pinned AI
// can take the prompt, and follows status and settings changes live.
export function watchPill(site: Site, onSwitch: () => void): PillWatcher {
  let hiddenOn: Status | undefined;
  let shown: { key: string; pill: PillHandle } | undefined;

  const update = async () => {
    const [settings, cache] = await Promise.all([
      settingsItem.getValue(),
      statusCacheItem.getValue(),
    ]);
    const status = cache[site.service]?.status;
    hiddenOn = stillHidden(hiddenOn, status);
    const target = pillTarget(site.service, settings.pinned, cache, hiddenOn);
    const key = target && hasProblem(status) ? `${target.service}:${status}` : undefined;
    if (shown?.key === key) return;
    shown?.pill.close();
    shown = undefined;
    if (key === undefined || target === undefined || !hasProblem(status)) return;
    const onHide = () => {
      hiddenOn = status;
      void update();
    };
    shown = { key, pill: showPill(site, { status, target, onSwitch, onHide }) };
  };

  const unwatch = [
    statusCacheItem.watch(() => void update()),
    settingsItem.watch(() => void update()),
  ];
  void update();
  return {
    place: () => shown?.pill.place(),
    stop: () => {
      for (const stop of unwatch) stop();
      shown?.pill.close();
    },
  };
}
