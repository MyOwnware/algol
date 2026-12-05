import { t } from "@/core/i18n";
import { formatAgo } from "@/core/time";
import type { Draft } from "./draft";

export interface RestoreToastProps {
  draft: Draft;
  now: number;
  onRestore: () => void;
  onDismiss: () => void;
}

// The toast stays until the user answers, or starts typing a new prompt.
export function RestoreToast({ draft, now, onRestore, onDismiss }: RestoreToastProps) {
  const ago = t(formatAgo(now - draft.savedAt));
  const count = draft.text.length.toLocaleString();
  return (
    <section class="toast" aria-labelledby="title">
      <span class="mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3" />
        </svg>
      </span>
      <div class="body">
        <div role="status">
          <h2 id="title">{t({ key: "rescueTitle" })}</h2>
          <p>{t({ key: "rescueDetail", substitutions: [count, ago] })}</p>
        </div>
        <div class="actions">
          <button type="button" class="dismiss" onClick={onDismiss}>
            {t({ key: "rescueDismiss" })}
          </button>
          <button type="button" class="restore" onClick={onRestore}>
            {t({ key: "rescueRestore" })}
          </button>
        </div>
      </div>
    </section>
  );
}
