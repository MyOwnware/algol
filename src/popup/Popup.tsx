import { t, type Text } from "@/core/i18n";
import type { ServiceStatus } from "@/core/status";
import type { PopupModel, Row, Summary } from "./model";
import { PromptCard, type PromptCardProps } from "./PromptCard";

const shapes: Record<ServiceStatus, string> = {
  ok: "●",
  degraded: "▲",
  down: "■",
  unknown: "○",
  none: "○",
};

interface PopupProps {
  model: PopupModel;
  refreshing: boolean;
  refreshFailed: boolean;
  onRefresh: () => void;
  onSettings: () => void;
  prompt?: PromptCardProps;
  shortcut?: string[];
}

export function Popup(props: PopupProps) {
  const { model, refreshing, refreshFailed, onRefresh, onSettings, prompt, shortcut } = props;
  return (
    <main class="popup">
      <Header refreshing={refreshing} onRefresh={onRefresh} onSettings={onSettings} />
      <SummaryCard summary={model.summary} checked={model.checked} />
      {model.offline && <p class="notice">{t({ key: "offline" })}</p>}
      {refreshFailed && (
        <p class="notice" role="status">
          {t({ key: "refreshFailed" })}
        </p>
      )}
      {prompt && <PromptCard {...prompt} />}
      <ServiceList heading={{ key: "sectionPinned" }} rows={model.pinned} />
      <ServiceList heading={{ key: "sectionOthers" }} rows={model.others} />
      {shortcut && <Footer keys={shortcut} />}
    </main>
  );
}

function Header({
  refreshing,
  onRefresh,
  onSettings,
}: Pick<PopupProps, "refreshing" | "onRefresh" | "onSettings">) {
  const label = t({ key: "refreshNow" });
  const settings = t({ key: "settings" });
  return (
    <header class="header">
      <span class="mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3" />
        </svg>
      </span>
      <h1 class="brand">{t({ key: "extName" })}</h1>
      <button
        type="button"
        class={refreshing ? "icon-button spinning" : "icon-button"}
        aria-label={label}
        title={label}
        disabled={refreshing}
        onClick={onRefresh}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 12a7 7 0 1 1-2.05-4.95M19 4v4h-4" />
        </svg>
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label={settings}
        title={settings}
        onClick={onSettings}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h10m4 0h2M4 17h4m4 0h8" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
      </button>
    </header>
  );
}

function SummaryCard({ summary, checked }: { summary: Summary; checked?: Text }) {
  const status = summaryStatus(summary);
  return (
    <section class={`summary status-${status}`} aria-live="polite">
      <p class="summary-title">
        <span class="shape" aria-hidden="true">
          {shapes[status]}
        </span>
        {t(summary.title)}
      </p>
      {summary.kind === "limit" && summary.timer && (
        <p class="timer">
          <span class="countdown">{summary.timer}</span>
          {summary.until && <span class="until">{t(summary.until)}</span>}
        </p>
      )}
      {summary.kind === "problem" && summary.incident && <p class="incident">{summary.incident}</p>}
      {summary.kind === "problem" && summary.alsoOnPage && (
        <p class="incident">{t({ key: "summaryAlsoOnPage" })}</p>
      )}
      {summary.kind === "problem" && summary.link && (
        <a class="status-link" href={summary.link} target="_blank" rel="noreferrer">
          {t({ key: "officialStatusPage" })} <span aria-hidden="true">↗</span>
        </a>
      )}
      <p class="checked">
        {t(checked ? { key: "checkedAgo", substitutions: [checked] } : { key: "notChecked" })}
      </p>
    </section>
  );
}

// A usage limit looks like a slow service: the amber triangle.
function summaryStatus(summary: Summary): ServiceStatus {
  if (summary.kind === "ok") return "ok";
  if (summary.kind === "noFeeds") return "none";
  if (summary.kind === "limit") return "degraded";
  return summary.status;
}

function ServiceList({ heading, rows }: { heading: Text; rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h2 class="section-label">{t(heading)}</h2>
      <ul class="rows">
        {rows.map((row) => (
          <ServiceRow key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

function ServiceRow({ row }: { row: Row }) {
  return (
    <li>
      <a class="row" href={row.chatUrl} target="_blank" rel="noreferrer">
        <span class="avatar" aria-hidden="true">
          {row.avatar}
        </span>
        <span class="name">
          {row.name}
          {row.warning && <span class="note">{t(row.warning)}</span>}
        </span>
        {row.limit ? <LimitStatus left={row.limit.left} /> : <RowStatus row={row} />}
      </a>
    </li>
  );
}

function RowStatus({ row }: { row: Row }) {
  return (
    <span class={`row-status status-${row.status}`}>
      <span class="shape" aria-hidden="true">
        {shapes[row.status]}
      </span>
      {t(row.label)}
    </span>
  );
}

function LimitStatus({ left }: { left?: Text }) {
  return (
    <span class="row-status status-degraded">
      <span class="shape" aria-hidden="true">
        {shapes.degraded}
      </span>
      {left ? (
        <>
          {t({ key: "rowLimit" })} · <span class="countdown">{t(left)}</span>
        </>
      ) : (
        t({ key: "rowLimitReached" })
      )}
    </span>
  );
}

function Footer({ keys }: { keys: string[] }) {
  return (
    <footer class="footer">
      {keys.map((key, i) => (
        <span key={key}>
          {i > 0 && " + "}
          <kbd>{key}</kbd>
        </span>
      ))}{" "}
      {t({ key: "shortcutHint" })}
    </footer>
  );
}
