const GAP = 8;
const MAX_LEVELS = 8;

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

interface Rect {
  top: number;
  right: number;
}

// Above the prompt area and right-aligned with it, so it never covers the send button;
// kept on screen when the area is at the very top.
export function pillPosition(area: Rect, pill: { width: number; height: number }) {
  return {
    top: Math.max(GAP, area.top - pill.height - GAP),
    left: Math.max(GAP, area.right - pill.width),
  };
}
