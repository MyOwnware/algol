import { t } from "@/core/i18n";
import { serviceName } from "@/core/services";
import type { Site } from "@/sites/site";

export interface PillProps {
  status: "degraded" | "down";
  target: Site;
  onSwitch: () => void;
  onHide: () => void;
}

export function Pill({ status, target, onSwitch, onHide }: PillProps) {
  const hide = t({ key: "pillHide" });
  return (
    <div class={`pill status-${status}`} role="region" aria-label={t({ key: "pillProblem" })}>
      <span class="dot" aria-hidden="true" />
      <span class="problem">{t({ key: "pillProblem" })}</span>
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
