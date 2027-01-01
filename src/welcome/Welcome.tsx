import { t, type MessageKey } from "@/core/i18n";
import { serviceName, type ServiceId } from "@/core/services";

export const PRIVACY_URL = "https://github.com/MyOwnware/algol/blob/main/PRIVACY.md";

export interface WelcomeProps {
  firefox: boolean;
  pinned: ServiceId[];
  shortcut?: string[];
  onOpenSettings: () => void;
}

export function Welcome({ firefox, pinned, shortcut, onOpenSettings }: WelcomeProps) {
  return (
    <main class="welcome">
      <header class="welcome-header">
        <span class="mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 8h13m-3-3 3 3-3 3M19 16H6m3-3-3 3 3 3" />
          </svg>
        </span>
        <h1 class="title">{t({ key: "welcomeTitle" })}</h1>
        <p class="hint">{t({ key: "welcomeIntro" })}</p>
      </header>
      <ol class="steps">
        <Step number={1} title="welcomePinTitle">
          <p>{t({ key: firefox ? "welcomePinFirefox" : "welcomePinChrome" })}</p>
        </Step>
        <Step number={2} title="welcomeOrderTitle">
          <p>{t({ key: "welcomeOrderText" })}</p>
          <ol class="order">
            {pinned.map((id) => (
              <li key={id}>{serviceName(id)}</li>
            ))}
          </ol>
          <button type="button" class="button" onClick={onOpenSettings}>
            {t({ key: "openSettings" })}
          </button>
        </Step>
        <Step number={3} title="welcomeSwitchTitle">
          <p>{t({ key: "welcomeSwitchPill" })}</p>
          <p>
            {t({ key: "welcomeSwitchShortcut" })} <Keys keys={shortcut} />
          </p>
          <p>{t({ key: "welcomeSwitchPopup" })}</p>
        </Step>
      </ol>
      <section class="card" aria-labelledby="access-title">
        <h2 id="access-title">{t({ key: "welcomeAccessTitle" })}</h2>
        <p>{t({ key: "welcomeAccessText" })}</p>
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          {t({ key: "privacyLink" })}
        </a>
      </section>
    </main>
  );
}

function Step(props: { number: number; title: MessageKey; children: preact.ComponentChildren }) {
  return (
    <li class="card step">
      <span class="step-number" aria-hidden="true">
        {props.number}
      </span>
      <div class="step-body">
        <h2>{t({ key: props.title })}</h2>
        {props.children}
      </div>
    </li>
  );
}

function Keys({ keys }: { keys?: string[] }) {
  if (keys === undefined) return <>{t({ key: "shortcutNone" })}</>;
  return (
    <span class="keys">
      {keys.map((key) => (
        <kbd key={key}>{key}</kbd>
      ))}
    </span>
  );
}
