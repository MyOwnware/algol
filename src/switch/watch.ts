import { settingsItem } from "@/core/settings";
import { formatClock } from "@/core/time";
import { pageSignalsItem } from "@/signals/store";
import { limitedServices, signalOf, withPageErrors } from "@/signals/view";
import type { Site } from "@/sites/site";
import { statusCacheItem } from "@/status/cache";
import { showPill } from "./mount";
import type { PillProps } from "./Pill";
import { pillTarget, problemOf, stillHidden, type Problem } from "./target";

type Shown = Omit<PillProps, "onSwitch" | "onHide">;

// Shows the pill while the site is slow or down, by its status page or its own page, or
// while the user's usage limit holds, and another pinned AI can take the prompt. Follows
// status, page signals and settings live. Returns a function that stops watching and
// removes the pill.
export function watchPill(site: Site, parent: HTMLElement, onSwitch: () => void): () => void {
  let hiddenOn: Problem | undefined;
  let shown: { key: string; close: () => void } | undefined;

  const update = async () => {
    const pill = await pillFor(site, hiddenOn);
    hiddenOn = stillHidden(hiddenOn, pill.problem);
    const key = pill.shown && JSON.stringify(pill.shown);
    if (shown?.key === key) return;
    shown?.close();
    shown = undefined;
    if (key === undefined || pill.shown === undefined) return;
    const onHide = () => {
      hiddenOn = pill.problem;
      void update();
    };
    shown = { key, close: showPill(parent, { ...pill.shown, onSwitch, onHide }) };
  };

  const unwatch = [
    statusCacheItem.watch(() => void update()),
    pageSignalsItem.watch(() => void update()),
    settingsItem.watch(() => void update()),
  ];
  void update();
  return () => {
    for (const stop of unwatch) stop();
    shown?.close();
  };
}

async function pillFor(
  site: Site,
  hiddenOn: Problem | undefined,
): Promise<{ problem?: Problem; shown?: Shown }> {
  const [settings, feeds, signals] = await Promise.all([
    settingsItem.getValue(),
    statusCacheItem.getValue(),
    pageSignalsItem.getValue(),
  ]);
  const now = Date.now();
  const cache = withPageErrors(feeds, signals, now);
  const limited = limitedServices(signals, now);
  const problem = problemOf(site.service, cache, limited);
  const target = pillTarget(
    site.service,
    settings.pinned,
    cache,
    limited,
    stillHidden(hiddenOn, problem),
  );
  if (problem === undefined || target === undefined) return { problem };
  const resetAt =
    problem === "limit" ? signalOf(signals, site.service, "limit", now)?.resetAt : undefined;
  const resets = resetAt === undefined ? undefined : formatClock(resetAt, now);
  return { problem, shown: { problem, source: site.service, resets, target } };
}
