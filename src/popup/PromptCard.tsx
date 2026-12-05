import { useEffect, useState } from "preact/hooks";
import { t } from "@/core/i18n";
import type { ServiceId } from "@/core/services";
import { statusLabels } from "@/core/status";
import type { PromptSection } from "./prompt";

const COPIED_FOR = 2_000;

export interface PromptCardProps {
  section: PromptSection;
  onSend: (target: ServiceId) => void;
  onCopy: () => void;
}

export function PromptCard({ section, onSend, onCopy }: PromptCardProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, COPIED_FOR);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  const copy = () => {
    onCopy();
    setCopied(true);
  };
  return (
    <section class="prompt" aria-labelledby="prompt-heading">
      <h2 class="prompt-head">
        <span id="prompt-heading">{t({ key: "promptHeading" })}</span>
        <span class="count">
          {t({ key: "promptCount", substitutions: [section.count.toLocaleString()] })}
        </span>
      </h2>
      <p class="preview">{section.preview}</p>
      {section.targets.length === 0 ? (
        <p class="no-target">{t({ key: "noWorkingTarget" })}</p>
      ) : (
        <p class="send-to">{t({ key: "sendTo" })}</p>
      )}
      <div class="targets">
        {section.targets.map((target) => (
          <button
            key={target.service}
            type="button"
            class={target.best ? "target best" : "target"}
            onClick={() => {
              onSend(target.service);
            }}
          >
            {target.name}
            {target.slow && <span class="slow"> · {t(statusLabels.degraded)}</span>}
            {target.best && (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            )}
          </button>
        ))}
        <button
          type="button"
          class="copy"
          aria-label={t({ key: "copyPrompt" })}
          title={t({ key: "copyPrompt" })}
          onClick={copy}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 9h10v10H9zM5 15V5h10" />
          </svg>
        </button>
        {copied && (
          <span class="copied" role="status">
            {t({ key: "copied" })}
          </span>
        )}
      </div>
      {section.targets.length > 0 && <p class="not-sent">{t({ key: "notSent" })}</p>}
    </section>
  );
}
