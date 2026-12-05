import { t, type Text } from "@/core/i18n";
import { serviceName, type ServiceId } from "@/core/services";
import type { Site } from "@/sites/site";
import type { Problem } from "./target";

export interface PillProps {
  problem: Problem;
  // The AI of this page, and when its usage limit resets, already formatted.
  source: ServiceId;
  resets?: string;
  target: Site;
  onSwitch: () => void;
  onHide: () => void;
}

function problemText({ problem, source, resets }: PillProps): Text {
  if (problem !== "limit") return { key: "pillProblem" };
  const name = serviceName(source);
  return resets === undefined
    ? { key: "pillLimit", substitutions: [name] }
    : { key: "pillLimitResets", substitutions: [name, resets] };
}

export function Pill(props: PillProps) {
  const { problem, target, onSwitch, onHide } = props;
  const hide = t({ key: "pillHide" });
  const text = t(problemText(props));
  return (
    <div class={`pill status-${problem}`} role="region" aria-label={text}>
      <span class="dot" aria-hidden="true" />
      <span class="problem">{text}</span>
      <button type="button" class="switch" onClick={onSwitch}>
        {t({ key: "pillSwitch", substitutions: [serviceName(target.service)] })}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </button>
      <button type="button" class="hide" aria-label={hide} title={hide} onClick={onHide}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
