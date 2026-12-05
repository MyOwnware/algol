// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { findPromptArea, pillPosition } from "@/switch/place";

afterEach(() => {
  document.body.replaceChildren();
});

function element(tag: string, ...children: Node[]): HTMLElement {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
}

describe("findPromptArea", () => {
  it("is the closest ancestor that holds the box and its buttons", () => {
    const box = element("div");
    const area = element("form", element("div", box), element("button"), element("button"));
    document.body.append(element("main", area, element("button")));
    expect(findPromptArea(box)).toBe(area);
  });

  it("is the box itself when no ancestor nearby has buttons", () => {
    const box = element("div");
    document.body.append(element("div", element("div", box)));
    expect(findPromptArea(box)).toBe(box);
  });
});

describe("pillPosition", () => {
  const pill = { width: 300, height: 40 };

  it("sits above the prompt area, right-aligned with it", () => {
    expect(pillPosition({ top: 500, right: 900 }, pill)).toEqual({ top: 452, left: 600 });
  });

  it("stays on screen when the area is at the top or narrow on the left", () => {
    expect(pillPosition({ top: 20, right: 100 }, pill)).toEqual({ top: 8, left: 8 });
  });
});
