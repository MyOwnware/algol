// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { BOX_TIMEOUT } from "@/rescue/page";
import { chatgpt } from "@/sites/chatgpt";
import { deliverTransfer } from "@/switch/deliver";
import { copyText, insertText } from "@/ui/edit";
import { getMessage } from "../helpers/messages";

vi.mock("@/ui/edit", () => ({ insertText: vi.fn(), copyText: vi.fn() }));

const transfer = { text: "line one\nline two", from: "claude" as const, createdAt: 0 };

function addBox(): HTMLElement {
  const box = document.createElement("textarea");
  box.name = "prompt";
  document.body.append(box);
  return box;
}

async function deliver() {
  const delivered = deliverTransfer(chatgpt, document.body, transfer, new AbortController().signal);
  await vi.advanceTimersByTimeAsync(BOX_TIMEOUT);
  return delivered;
}

const toastText = () => document.querySelector("algol-toast")?.shadowRoot?.textContent ?? "";
const button = (name: string) =>
  [...(document.querySelector("algol-toast")?.shadowRoot?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent === name,
  );

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
  vi.useFakeTimers();
  vi.mocked(insertText).mockReset();
  vi.mocked(copyText).mockReset();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("deliverTransfer", () => {
  it("pastes the prompt without sending it and says where it came from", async () => {
    const box = addBox();
    vi.mocked(insertText).mockImplementation((target, text) => {
      (target as HTMLTextAreaElement).value = text;
    });
    await deliver();
    expect(insertText).toHaveBeenCalledWith(box, transfer.text);
    expect(toastText()).toContain("Prompt moved from Claude");
    expect(toastText()).toContain("Review it and press send.");
  });

  it.each([
    [
      "the browser refuses the insertion",
      () => {
        throw new Error("refused");
      },
    ],
    ["the editor drops the text", () => undefined],
  ])("offers to copy the prompt when %s", async (_, insert) => {
    addBox();
    vi.mocked(insertText).mockImplementation(insert);
    await deliver();
    expect(toastText()).toContain("Couldn't paste your prompt.");
    button("Copy prompt")?.click();
    expect(copyText).toHaveBeenCalledWith(transfer.text);
  });

  it("offers to copy the prompt when the page has no prompt box", async () => {
    await deliver();
    expect(insertText).not.toHaveBeenCalled();
    expect(toastText()).toContain("Couldn't paste your prompt.");
  });
});
