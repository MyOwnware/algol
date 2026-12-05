import type { Status } from "@/core/status";
import { settingsItem } from "@/core/settings";
import type { Site } from "@/sites/site";
import { statusCacheItem } from "@/status/cache";
import { showPill } from "./mount";
import { hasProblem, pillTarget, stillHidden } from "./target";

// Shows the pill while the site's official status is slow or down and another pinned AI
// can take the prompt, and follows status and settings changes live.
// Returns a function that stops watching and removes the pill.
export function watchPill(site: Site, parent: HTMLElement, onSwitch: () => void): () => void {
  let hiddenOn: Status | undefined;
  let shown: { key: string; close: () => void } | undefined;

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
    shown?.close();
    shown = undefined;
    if (key === undefined || target === undefined || !hasProblem(status)) return;
    const onHide = () => {
      hiddenOn = status;
      void update();
    };
    shown = { key, close: showPill(parent, { status, target, onSwitch, onHide }) };
  };

  const unwatch = [
    statusCacheItem.watch(() => void update()),
    settingsItem.watch(() => void update()),
  ];
  void update();
  return () => {
    for (const stop of unwatch) stop();
    shown?.close();
  };
}
