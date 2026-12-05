// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { claude } from "@/sites/claude";
import { createDock } from "@/ui/dock";

afterEach(() => {
  document.body.replaceChildren();
});

function addClaudeBox(): void {
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.testid = "chat-input";
  document.body.append(box);
}

const docks = () => document.querySelectorAll("algol-dock");

describe("createDock", () => {
  it("places one fixed column above the prompt box", () => {
    addClaudeBox();
    // A content script left over from before an extension update must not leave its dock.
    const leftOver = createDock(claude);
    const dock = createDock(claude);
    leftOver.stop();
    expect(docks()).toHaveLength(1);
    expect(dock.element.style.position).toBe("fixed");
    expect(dock.element.style.bottom).not.toBe("16px");
    dock.stop();
    expect(docks()).toHaveLength(0);
  });

  it("sits in the bottom-right corner while the page has no prompt box", () => {
    const dock = createDock(claude);
    expect(dock.element.style.right).toBe("16px");
    expect(dock.element.style.bottom).toBe("16px");
    dock.stop();
  });

  it("places itself again at most once per frame", async () => {
    const dock = createDock(claude);
    const frame = vi.spyOn(window, "requestAnimationFrame");
    dock.place();
    dock.place();
    dispatchEvent(new Event("resize"));
    expect(frame).toHaveBeenCalledOnce();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    addClaudeBox();
    dock.place();
    expect(frame).toHaveBeenCalledTimes(3);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(dock.element.style.bottom).not.toBe("16px");
    dock.place();
    dock.stop();
    frame.mockRestore();
  });
});
