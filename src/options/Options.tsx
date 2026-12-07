import { useEffect, useRef, useState } from "preact/hooks";
import { t, type MessageKey } from "@/core/i18n";
import { hasFeed, serviceName, statusHosts, type ServiceId } from "@/core/services";
import { REFRESH_CHOICES, type Settings } from "@/core/settings";
import { moveService, setPinned } from "@/settings/order";

export const SOURCE_URL = "https://github.com/MyOwnware/algol";

export type AlertSetting = "limitAlerts" | "outageAlerts";

export interface OptionsProps {
  settings: Settings;
  // Whether the optional "notifications" permission is granted.
  alertsAllowed: boolean;
  // Resolves to false when the user refuses the permission.
  onAlert: (key: AlertSetting, on: boolean) => Promise<boolean>;
  shortcut?: string[];
  firefox: boolean;
  version: string;
  onChange: (settings: Settings) => void;
  onOpenShortcuts: () => void;
  onReset: () => Promise<void>;
}

type Change = (settings: Settings) => void;

const SECTIONS: [string, MessageKey][] = [
  ["services", "navServices"],
  ["shortcut", "navShortcut"],
  ["rescue", "navRescue"],
  ["detection", "navDetection"],
  ["alerts", "navAlerts"],
  ["privacy", "navPrivacy"],
];

export function Options(props: OptionsProps) {
  const { settings, onChange } = props;
  return (
    <div class="page">
      <Sidebar version={props.version} />
      <main class="sections">
        <Services settings={settings} onChange={onChange} />
        <Shortcut
          keys={props.shortcut}
          firefox={props.firefox}
          onOpenShortcuts={props.onOpenShortcuts}
        />
        <Toggle
          id="rescue"
          title="navRescue"
          label="rescueLabel"
          hint="rescueHint"
          checked={settings.rescue}
          onToggle={(rescue) => {
            onChange({ ...settings, rescue });
          }}
        />
        <Toggle
          id="detection"
          title="navDetection"
          label="detectionLabel"
          hint="detectionHint"
          checked={settings.detection}
          onToggle={(detection) => {
            onChange({ ...settings, detection });
          }}
        />
        <Alerts settings={settings} allowed={props.alertsAllowed} onAlert={props.onAlert} />
        <Privacy onReset={props.onReset} />
      </main>
    </div>
  );
}

function Sidebar({ version }: { version: string }) {
  return (
    <aside class="sidebar">
      <p class="brand">
        <span class="mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3" />
          </svg>
        </span>
        {t({ key: "extName" })}
      </p>
      <h1 class="title">{t({ key: "settings" })}</h1>
      <nav aria-label={t({ key: "settings" })}>
        <ul>
          {SECTIONS.map(([id, key]) => (
            <li key={id}>
              <a href={`#${id}`}>{t({ key })}</a>
            </li>
          ))}
        </ul>
      </nav>
      <p class="footer">{t({ key: "optionsFooter", substitutions: [version] })}</p>
    </aside>
  );
}

function Section(props: { id: string; title: MessageKey; children: preact.ComponentChildren }) {
  return (
    <section id={props.id} class="card" aria-labelledby={`${props.id}-title`}>
      <h2 id={`${props.id}-title`}>{t({ key: props.title })}</h2>
      {props.children}
    </section>
  );
}

function Services({ settings, onChange }: { settings: Settings; onChange: Change }) {
  // A refusal is about one attempt: any other settings, saved here or elsewhere, hide it.
  const [refused, setRefused] = useState<{ id: ServiceId; settings: Settings }>();
  const pin = (id: ServiceId, pinned: boolean) => {
    const next = setPinned(settings, id, pinned);
    setRefused(next ? undefined : { id, settings });
    if (next) onChange({ ...settings, ...next });
  };
  const move = (id: ServiceId, step: -1 | 1) => {
    setRefused(undefined);
    onChange({ ...settings, ...moveService(settings, id, step) });
  };
  return (
    <Section id="services" title="navServices">
      <p class="hint">{t({ key: "servicesHint" })}</p>
      <ol class="services">
        {settings.order.map((id, index) => (
          <ServiceRow
            key={id}
            id={id}
            position={index}
            last={index === settings.order.length - 1}
            pinned={settings.pinned.includes(id)}
            refused={refused?.id === id && refused.settings === settings}
            onPin={pin}
            onMove={move}
          />
        ))}
      </ol>
      <Interval settings={settings} onChange={onChange} />
    </Section>
  );
}

interface ServiceRowProps {
  id: ServiceId;
  position: number;
  last: boolean;
  pinned: boolean;
  refused: boolean;
  onPin: (id: ServiceId, pinned: boolean) => void;
  onMove: (id: ServiceId, step: -1 | 1) => void;
}

function ServiceRow({ id, position, last, pinned, refused, onPin, onMove }: ServiceRowProps) {
  const name = serviceName(id);
  return (
    <li class="service">
      <span class="position" aria-hidden="true">
        {position + 1}
      </span>
      <span class="label">
        <span class="name">{name}</span>
        <span class="feed">{t({ key: hasFeed(id) ? "feedYes" : "feedNo" })}</span>
      </span>
      <label class="check">
        <input
          type="checkbox"
          checked={pinned}
          aria-label={t({ key: "pinService", substitutions: [name] })}
          onChange={(event) => {
            onPin(id, event.currentTarget.checked);
          }}
        />
        <span aria-hidden="true">{t({ key: "pinned" })}</span>
      </label>
      <MoveButton
        name={name}
        step={-1}
        disabled={position === 0}
        onMove={() => {
          onMove(id, -1);
        }}
      />
      <MoveButton
        name={name}
        step={1}
        disabled={last}
        onMove={() => {
          onMove(id, 1);
        }}
      />
      {refused && (
        <p class="refused" role="alert">
          {t({ key: "lastPinned" })}
        </p>
      )}
    </li>
  );
}

// aria-disabled, not disabled: a button that reaches the end keeps the keyboard focus.
function MoveButton(props: { name: string; step: -1 | 1; disabled: boolean; onMove: () => void }) {
  const label = t({ key: props.step < 0 ? "moveUp" : "moveDown", substitutions: [props.name] });
  return (
    <button
      type="button"
      class="icon-button"
      aria-label={label}
      title={label}
      aria-disabled={props.disabled}
      onClick={() => {
        if (!props.disabled) props.onMove();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={props.step < 0 ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
      </svg>
    </button>
  );
}

function Interval({ settings, onChange }: { settings: Settings; onChange: Change }) {
  return (
    <label class="interval">
      {t({ key: "checkEvery" })}
      <select
        value={String(settings.refreshMinutes)}
        onChange={(event) => {
          onChange({ ...settings, refreshMinutes: Number(event.currentTarget.value) });
        }}
      >
        {REFRESH_CHOICES.map((minutes) => (
          <option key={minutes} value={minutes}>
            {t({ key: "minutes", substitutions: [String(minutes)] })}
          </option>
        ))}
      </select>
    </label>
  );
}

interface ShortcutProps {
  keys?: string[];
  firefox: boolean;
  onOpenShortcuts: () => void;
}

function Shortcut({ keys, firefox, onOpenShortcuts }: ShortcutProps) {
  return (
    <Section id="shortcut" title="navShortcut">
      <p>
        {t({ key: "shortcutCurrent" })}{" "}
        {keys ? (
          <span class="keys">
            {keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </span>
        ) : (
          t({ key: "shortcutNone" })
        )}
      </p>
      {firefox ? (
        <p class="hint">{t({ key: "shortcutFirefox" })}</p>
      ) : (
        <button type="button" class="button" onClick={onOpenShortcuts}>
          {t({ key: "shortcutChange" })}
        </button>
      )}
    </Section>
  );
}

interface ToggleProps {
  id: string;
  title: MessageKey;
  label: MessageKey;
  hint: MessageKey;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}

function Toggle({ id, title, label, hint, checked, onToggle }: ToggleProps) {
  return (
    <Section id={id} title={title}>
      <label class="check">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            onToggle(event.currentTarget.checked);
          }}
        />
        <span>{t({ key: label })}</span>
      </label>
      <p id={`${id}-hint`} class="hint">
        {t({ key: hint })}
      </p>
    </Section>
  );
}

interface AlertsProps {
  settings: Settings;
  allowed: boolean;
  onAlert: OptionsProps["onAlert"];
}

const ALERTS: [AlertSetting, MessageKey][] = [
  ["limitAlerts", "limitAlertsLabel"],
  ["outageAlerts", "outageAlertsLabel"],
];

// A switch is on only while the browser also allows notifications.
function Alerts({ settings, allowed, onAlert }: AlertsProps) {
  const [refused, setRefused] = useState(false);
  return (
    <Section id="alerts" title="navAlerts">
      {ALERTS.map(([key, label]) => (
        <label key={key} class="check">
          <input
            type="checkbox"
            checked={allowed && settings[key]}
            aria-describedby="alerts-hint"
            onChange={(event) => {
              void onAlert(key, event.currentTarget.checked).then((granted) => {
                setRefused(!granted);
              });
            }}
          />
          <span>{t({ key: label })}</span>
        </label>
      ))}
      {refused && (
        <p class="refused" role="alert">
          {t({ key: "alertsRefused" })}
        </p>
      )}
      <p id="alerts-hint" class="hint">
        {t({ key: "alertsHint" })}
      </p>
    </Section>
  );
}

function Privacy({ onReset }: { onReset: () => Promise<void> }) {
  return (
    <Section id="privacy" title="navPrivacy">
      <p>{t({ key: "privacyIntro" })}</p>
      <ul class="hosts">
        {statusHosts().map((host) => (
          <li key={host}>{host}</li>
        ))}
      </ul>
      <div class="stored">
        <Fact title="storedLocalTitle" text="storedLocalText" />
        <Fact title="storedSessionTitle" text="storedSessionText" />
        <Fact title="neverSentTitle" text="neverSentText" />
      </div>
      <a class="button" href={SOURCE_URL} target="_blank" rel="noreferrer">
        {t({ key: "viewSource" })}
      </a>
      <Reset onReset={onReset} />
    </Section>
  );
}

function Fact({ title, text }: { title: MessageKey; text: MessageKey }) {
  return (
    <div class="fact">
      <h3>{t({ key: title })}</h3>
      <p>{t({ key: text })}</p>
    </div>
  );
}

type ResetState = "idle" | "confirming" | "done";

// Asked in the page, not with window.confirm, so it reads like the rest of the page.
function Reset({ onReset }: { onReset: () => Promise<void> }) {
  const [state, setState] = useState<ResetState>("idle");
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state === "confirming") cancel.current?.focus();
  }, [state]);
  if (state !== "confirming") {
    return (
      <div class="reset">
        <button
          type="button"
          class="button danger"
          onClick={() => {
            setState("confirming");
          }}
        >
          {t({ key: "resetAll" })}
        </button>
        {state === "done" && <p role="status">{t({ key: "resetDone" })}</p>}
      </div>
    );
  }
  return (
    <div class="reset confirm" role="group" aria-labelledby="reset-question">
      <p id="reset-question">{t({ key: "resetQuestion" })}</p>
      <button
        type="button"
        class="button danger"
        onClick={() => {
          void onReset().then(() => {
            setState("done");
          });
        }}
      >
        {t({ key: "resetYes" })}
      </button>
      <button
        type="button"
        class="button"
        ref={cancel}
        onClick={() => {
          setState("idle");
        }}
      >
        {t({ key: "resetCancel" })}
      </button>
    </div>
  );
}
