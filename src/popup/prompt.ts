import type { PromptReply } from "@/core/messages";
import { serviceName, type ServiceId } from "@/core/services";
import { isBlank } from "@/rescue/draft";
import type { StatusCache } from "@/status/cache";
import { SWITCH_COMMAND } from "@/switch/switch";
import { chooseTarget, switchCandidates } from "@/switch/target";

// The preview shows two lines; the rest of a long prompt is never put in the page.
const PREVIEW_LENGTH = 400;

export interface PromptTarget {
  service: ServiceId;
  name: string;
  slow: boolean;
  best: boolean;
}

export interface PromptSection {
  count: number;
  preview: string;
  targets: PromptTarget[];
}

// Only for a supported chat tab with a prompt: otherwise the popup has no such section.
export function promptSection(
  prompt: PromptReply | undefined,
  pinned: readonly ServiceId[],
  cache: StatusCache,
  limited: readonly ServiceId[],
): PromptSection | undefined {
  if (prompt === undefined || isBlank(prompt.text)) return undefined;
  const best = chooseTarget(prompt.service, pinned, cache, limited);
  const targets = switchCandidates(prompt.service, pinned, cache, limited).map((site) => ({
    service: site.service,
    name: serviceName(site.service),
    slow: cache[site.service]?.status === "degraded",
    best: site === best,
  }));
  return {
    count: prompt.text.length,
    preview: prompt.text.slice(0, PREVIEW_LENGTH),
    targets,
  };
}

// The keys of the switch shortcut, or undefined when the user removed it.
export function shortcutKeys(commands: { name?: string; shortcut?: string }[]) {
  const shortcut = commands.find((command) => command.name === SWITCH_COMMAND)?.shortcut;
  return shortcut ? shortcut.split("+") : undefined;
}
