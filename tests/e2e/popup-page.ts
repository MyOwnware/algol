import { writeFileSync } from "node:fs";
import { expect, type CDPSession, type Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import type { Launched } from "./extension";

declare const chrome: typeof browser;

interface TargetInfo {
  targetId: string;
  url: string;
}

interface Reply {
  id?: number;
  result?: { result?: { value?: unknown }; data?: string };
  error?: { message: string };
}

// The popup opened by action.openPopup() is a real popup, with the chat page as the active
// tab, but Playwright does not list it among its pages. The test drives it over the Chrome
// DevTools Protocol instead, through the chat page's session.
export interface PopupPage {
  text: () => Promise<string>;
  click: (name: string) => Promise<void>;
  screenshot: (path: string, scheme: "light" | "dark") => Promise<void>;
}

export async function openPopup({ context, worker }: Launched, page: Page): Promise<PopupPage> {
  await page.bringToFront();
  await worker.evaluate(() => chrome.action.openPopup());
  const cdp = await context.newCDPSession(page);
  let popup: TargetInfo | undefined;
  await expect
    .poll(async () => {
      const { targetInfos } = (await cdp.send("Target.getTargets")) as {
        targetInfos: TargetInfo[];
      };
      popup = targetInfos.find((target) => target.url.endsWith("/popup.html"));
      return popup !== undefined;
    })
    .toBe(true);
  if (popup === undefined) throw new Error("The popup did not open");
  const call = await attach(cdp, popup.targetId);
  const evaluate = async (expression: string) =>
    (await call("Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;

  return {
    text: async () => String(await evaluate("document.body.innerText")),
    // A real mouse click, so that the popup gets the user gesture that copying needs.
    click: async (name) => {
      const box = (await evaluate(`(() => {
        const button = [...document.querySelectorAll("button")].find(
          (b) => b.textContent.trim() === ${JSON.stringify(name)} || b.ariaLabel === ${JSON.stringify(name)},
        );
        const rect = button?.getBoundingClientRect();
        return rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      })()`)) as { x: number; y: number } | undefined;
      if (box === undefined) throw new Error(`No button "${name}" in the popup`);
      for (const type of ["mousePressed", "mouseReleased"]) {
        await call("Input.dispatchMouseEvent", { type, ...box, button: "left", clickCount: 1 });
      }
    },
    screenshot: async (path, scheme) => {
      const features = [{ name: "prefers-color-scheme", value: scheme }];
      await call("Emulation.setEmulatedMedia", { features });
      const shot = await call("Page.captureScreenshot", { format: "png" });
      if (shot?.data === undefined) throw new Error("No screenshot of the popup");
      writeFileSync(path, Buffer.from(shot.data, "base64"));
    },
  };
}

// Commands go to the popup inside the page's session, and replies come back as events.
async function attach(cdp: CDPSession, targetId: string) {
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: false });
  const waiting = new Map<number, (reply: Reply) => void>();
  cdp.on("Target.receivedMessageFromTarget", (event: { message: string }) => {
    const reply = JSON.parse(event.message) as Reply;
    if (reply.id !== undefined) waiting.get(reply.id)?.(reply);
  });
  let lastId = 0;
  return async (method: string, params: object): Promise<Reply["result"]> => {
    lastId += 1;
    const id = lastId;
    const reply = new Promise<Reply>((resolve) => waiting.set(id, resolve));
    const message = JSON.stringify({ id, method, params });
    await cdp.send("Target.sendMessageToTarget", { sessionId, message });
    const { result, error } = await reply;
    if (error) throw new Error(`${method}: ${error.message}`);
    return result;
  };
}
