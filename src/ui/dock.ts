import { findPromptBox } from "@/rescue/page";
import type { Site } from "@/sites/site";
import { dockOffsets, findPromptArea } from "./place";

const TAG = "algol-dock";

export interface Dock {
  element: HTMLElement;
  place: () => void;
  stop: () => void;
}

// One column for the pill and the notices, so they never cover the site's own menus,
// the prompt box, its send button or each other.
export function createDock(site: Site): Dock {
  for (const old of document.querySelectorAll(TAG)) old.remove();
  const element = document.createElement(TAG);
  // It spans from the left edge so that its content can never be wider than the window;
  // clicks on its empty part reach the page.
  Object.assign(element.style, {
    position: "fixed",
    left: "8px",
    zIndex: "2147483647",
    pointerEvents: "none",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "8px",
  });
  document.body.append(element);

  let frame: number | undefined;
  const placeNow = () => {
    frame = undefined;
    const box = findPromptBox(site);
    const { clientWidth, clientHeight } = document.documentElement;
    const prompt = box && {
      box: box.getBoundingClientRect(),
      area: findPromptArea(box).getBoundingClientRect(),
    };
    const { right, bottom } = dockOffsets(prompt, { width: clientWidth, height: clientHeight });
    element.style.right = `${String(right)}px`;
    element.style.bottom = `${String(bottom)}px`;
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
    element,
    place,
    stop: () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      removeEventListener("resize", place, options);
      removeEventListener("scroll", place, options);
      element.remove();
    },
  };
}
