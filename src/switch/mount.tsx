import { render } from "preact";
import { findPromptBox } from "@/rescue/page";
import type { Site } from "@/sites/site";
import { mountInShadow } from "@/ui/shadow";
import { Pill, type PillProps } from "./Pill";
import css from "./pill.css?inline";
import { findPromptArea, pillPosition } from "./place";

export interface PillHandle {
  place: () => void;
  close: () => void;
}

export function showPill(site: Site, props: PillProps): PillHandle {
  const { host, root } = mountInShadow("algol-pill", css);
  root.className = "anchor";
  render(<Pill {...props} />, root);

  let frame: number | undefined;
  const placeNow = () => {
    frame = undefined;
    const box = findPromptBox(site);
    root.hidden = box === undefined;
    if (box === undefined) return;
    const { top, left } = pillPosition(
      findPromptArea(box).getBoundingClientRect(),
      root.getBoundingClientRect(),
    );
    root.style.top = `${String(top)}px`;
    root.style.left = `${String(left)}px`;
  };
  // The site moves its prompt area as the user types and scrolls, so placing is cheap
  // and runs at most once per frame.
  const place = () => {
    frame ??= requestAnimationFrame(placeNow);
  };
  const options = { capture: true, passive: true };
  addEventListener("resize", place, options);
  addEventListener("scroll", place, options);
  placeNow();

  return {
    place,
    close: () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      removeEventListener("resize", place, options);
      removeEventListener("scroll", place, options);
      render(null, root);
      host.remove();
    },
  };
}
