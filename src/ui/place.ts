const GAP = 8;
const EDGE = 16;
const MAX_LEVELS = 8;
// A composer's frame and toolbar rarely reach this far above its box.
const MAX_FRAME = 96;

// The prompt area is the box with its buttons, send included: the closest ancestor that
// holds at least two buttons.
export function findPromptArea(box: HTMLElement): HTMLElement {
  let area: HTMLElement = box;
  for (let level = 0; level < MAX_LEVELS && area.parentElement; level += 1) {
    area = area.parentElement;
    if (area.querySelectorAll("button").length >= 2) return area;
  }
  return box;
}

interface Size {
  width: number;
  height: number;
}

interface Edges {
  top: number;
  right: number;
}

// Distances from the window's bottom-right corner: just above the prompt area and
// right-aligned with it, or in the corner when the page has no prompt box. Measuring
// from the bottom lets the dock grow upwards without knowing its own height.
// An area that starts far above the box is a page section, not the composer: then the
// box itself is the anchor.
export function dockOffsets(
  prompt: { box: Edges; area: Edges } | undefined,
  viewport: Size,
): { right: number; bottom: number } {
  if (prompt === undefined) return { right: EDGE, bottom: EDGE };
  const { box, area } = prompt;
  const anchor = area.top >= box.top - MAX_FRAME ? area : box;
  return {
    right: Math.max(GAP, viewport.width - anchor.right),
    bottom: Math.max(GAP, viewport.height - anchor.top + GAP),
  };
}
