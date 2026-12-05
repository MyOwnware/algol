import { render } from "preact";
import { mountInShadow } from "./shadow";
import { Toast, type ToastAction } from "./Toast";
import css from "./toast.css?inline";

export interface ToastOptions {
  title: string;
  detail?: string;
  action?: ToastAction;
  onDismiss?: () => void;
}

// One toast at a time: showing a toast replaces the one before. Returns a function that
// closes the toast without running either button's action.
export function showToast(
  parent: HTMLElement,
  { title, detail, action, onDismiss }: ToastOptions,
): () => void {
  const { host, root } = mountInShadow("algol-toast", css, parent);
  const close = () => {
    render(null, root);
    host.remove();
  };
  const closeThen = (run?: () => void) => () => {
    close();
    run?.();
  };
  render(
    <Toast
      title={title}
      detail={detail}
      action={action && { label: action.label, run: closeThen(action.run) }}
      onDismiss={closeThen(onDismiss)}
    />,
    root,
  );
  return close;
}
