// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { dockOffsets, findPromptArea } from "@/ui/place";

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

describe("dockOffsets", () => {
  const viewport = { width: 1280, height: 800 };
  const box = { top: 700, right: 1000 };

  it("sits just above the prompt area, right-aligned with it", () => {
    const area = { top: 680, right: 1040 };
    expect(dockOffsets({ box, area }, viewport)).toEqual({ right: 240, bottom: 128 });
  });

  it("sits above the box when the area found is a whole page section", () => {
    const area = { top: 0, right: 1280 };
    expect(dockOffsets({ box, area }, viewport)).toEqual({ right: 280, bottom: 108 });
  });

  it("stays on screen when the area reaches the window's edge", () => {
    const area = { top: 900, right: 1280 };
    expect(dockOffsets({ box: area, area }, viewport)).toEqual({ right: 8, bottom: 8 });
  });

  it("sits in the bottom-right corner when the page has no prompt box", () => {
    expect(dockOffsets(undefined, viewport)).toEqual({ right: 16, bottom: 16 });
  });
});
