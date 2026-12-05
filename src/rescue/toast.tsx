import { render } from "preact";
import type { Draft } from "./draft";
import { RestoreToast } from "./RestoreToast";
import css from "./toast.css?inline";

export interface ToastActions {
  onRestore: () => void;
  onDismiss: () => void;
}

// A shadow root keeps the page's styles out of the toast and ours out of the page.
// Nothing here assigns innerHTML, which pages with Trusted Types (Gemini) would refuse.
// Returns a function that closes the toast without running either action.
export function showRestoreToast(draft: Draft, now: number, actions: ToastActions): () => void {
  const host = document.createElement("algol-restore");
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const root = document.createElement("div");
  shadow.append(style, root);
  document.body.append(host);

  const close = () => {
    render(null, root);
    host.remove();
  };
  const closeThen = (action: () => void) => () => {
    close();
    action();
  };
  render(
    <RestoreToast
      draft={draft}
      now={now}
      onRestore={closeThen(actions.onRestore)}
      onDismiss={closeThen(actions.onDismiss)}
    />,
    root,
  );
  return close;
}
