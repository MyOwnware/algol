import { t } from "@/core/i18n";

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastProps {
  title: string;
  detail?: string;
  action?: ToastAction;
  onDismiss: () => void;
}

export function Toast({ title, detail, action, onDismiss }: ToastProps) {
  return (
    <section class="toast" aria-labelledby="title">
      <span class="mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3" />
        </svg>
      </span>
      <div class="body">
        <div role="status">
          <h2 id="title">{title}</h2>
          {detail === undefined ? null : <p>{detail}</p>}
        </div>
        <div class="actions">
          <button type="button" class="dismiss" onClick={onDismiss}>
            {t({ key: "dismiss" })}
          </button>
          {action === undefined ? null : (
            <button type="button" class="primary" onClick={action.run}>
              {action.label}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
