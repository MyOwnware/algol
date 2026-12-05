import { describe, expect, it } from "vitest";
import type { ServiceId } from "@/core/services";
import { promptSection, shortcutKeys } from "@/popup/prompt";
import type { StatusCache } from "@/status/cache";

type State = "ok" | "degraded" | "down" | "unknown";

function cacheOf(statuses: Partial<Record<ServiceId, State>>): StatusCache {
  return Object.fromEntries(
    Object.entries(statuses).map(([id, status]) => [id, { status, fetchedAt: 0, failures: 0 }]),
  );
}

const PINNED: ServiceId[] = ["claude", "chatgpt", "gemini"];
const PROMPT = { service: "claude" as const, text: "line one\nline two" };

describe("promptSection", () => {
  it("is absent when the active tab is not a supported chat page", () => {
    expect(promptSection(undefined, PINNED, cacheOf({}), [])).toBeUndefined();
  });

  it("is absent when the prompt is empty", () => {
    expect(
      promptSection({ service: "claude", text: " \n " }, PINNED, cacheOf({}), []),
    ).toBeUndefined();
  });

  it("offers every candidate in pinned order, the best one first among equals", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "ok", gemini: "ok" });
    expect(promptSection(PROMPT, PINNED, cache, [])).toEqual({
      count: 17,
      preview: "line one\nline two",
      targets: [
        { service: "chatgpt", name: "ChatGPT", slow: false, best: true },
        { service: "gemini", name: "Gemini", slow: false, best: false },
      ],
    });
  });

  it("keeps pinned order when the best target comes later, and marks a slow one", () => {
    const cache = cacheOf({ claude: "down", chatgpt: "degraded", gemini: "ok" });
    expect(promptSection(PROMPT, PINNED, cache, [])?.targets).toEqual([
      { service: "chatgpt", name: "ChatGPT", slow: true, best: false },
      { service: "gemini", name: "Gemini", slow: false, best: true },
    ]);
  });

  it("leaves out AIs that are down", () => {
    const cache = cacheOf({ claude: "ok", chatgpt: "down", gemini: "unknown" });
    expect(promptSection(PROMPT, PINNED, cache, [])?.targets.map((t) => t.service)).toEqual([
      "gemini",
    ]);
  });

  it("leaves out AIs whose usage limit the user has reached", () => {
    const cache = cacheOf({ claude: "ok", chatgpt: "ok", gemini: "ok" });
    expect(promptSection(PROMPT, PINNED, cache, ["chatgpt"])?.targets).toEqual([
      { service: "gemini", name: "Gemini", slow: false, best: true },
    ]);
  });

  it("has no target when every other AI is down", () => {
    const cache = cacheOf({ claude: "ok", chatgpt: "down", gemini: "down" });
    expect(promptSection(PROMPT, PINNED, cache, [])?.targets).toEqual([]);
  });

  it("puts only the start of a long prompt in the preview, and counts all of it", () => {
    const section = promptSection(
      { service: "claude", text: "a".repeat(5_000) },
      PINNED,
      cacheOf({}),
      [],
    );
    expect(section?.count).toBe(5_000);
    expect(section?.preview).toHaveLength(400);
  });
});

describe("shortcutKeys", () => {
  it("splits the switch shortcut into keys", () => {
    const commands = [
      { name: "_execute_action", shortcut: "Alt+A" },
      { name: "switch-prompt", shortcut: "Alt+Shift+S" },
    ];
    expect(shortcutKeys(commands)).toEqual(["Alt", "Shift", "S"]);
  });

  it.each([
    ["the user removed it", [{ name: "switch-prompt", shortcut: "" }]],
    ["the browser reports no shortcut", [{ name: "switch-prompt" }]],
    ["the command is missing", []],
  ])("is absent when %s", (_, commands) => {
    expect(shortcutKeys(commands)).toBeUndefined();
  });
});
