import { render } from "preact";
import { mountInShadow } from "@/ui/shadow";
import { Pill, type PillProps } from "./Pill";
import css from "./pill.css?inline";

// Returns a function that removes the pill.
export function showPill(parent: HTMLElement, props: PillProps): () => void {
  const { host, root } = mountInShadow("algol-pill", css, parent);
  render(<Pill {...props} />, root);
  return () => {
    render(null, root);
    host.remove();
  };
}
