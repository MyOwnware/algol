import { describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { isOwnMessage, isPromptReply, isTabMessage, sendMessage } from "@/core/messages";

const OWN = "own-extension-id";

describe("isOwnMessage", () => {
  it.each([
    { type: "refresh" },
    { type: "saveDraft", text: "hello" },
    { type: "getDraft" },
    { type: "deleteDraft" },
    { type: "switch" },
    { type: "claimTransfer" },
    { type: "readTab", tabId: 3 },
    { type: "switchTab", tabId: 3, index: 0, target: "gemini" },
  ])("accepts $type from our own extension", (message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(true);
  });

  it.each([
    ["another extension", { id: "other" }],
    ["a sender without an id", {}],
  ])("rejects a message from %s", (_, sender) => {
    expect(isOwnMessage({ type: "refresh" }, sender, OWN)).toBe(false);
  });

  it.each([
    ["an unknown type", { type: "delete" }],
    ["a draft without text", { type: "saveDraft" }],
    ["a draft with text that is not a string", { type: "saveDraft", text: 42 }],
    ["a type that is not a string", { type: 1 }],
    ["null", null],
    ["a string", "refresh"],
  ])("rejects %s", (_, message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(false);
  });
});

describe("isTabMessage", () => {
  it.each([
    { type: "readPrompt" },
    { type: "notice", notice: "nothingToMove" },
    { type: "notice", notice: "noTarget" },
  ])("accepts $type from our own extension", (message) => {
    expect(isTabMessage(message, { id: OWN }, OWN)).toBe(true);
  });

  it.each([
    ["another extension", { type: "readPrompt" }, "other"],
    ["an unknown notice", { type: "notice", notice: "hello" }, OWN],
    ["a notice without a key", { type: "notice" }, OWN],
    ["a background message", { type: "refresh" }, OWN],
    ["null", null, OWN],
  ])("rejects %s", (_, message, id) => {
    expect(isTabMessage(message, { id }, OWN)).toBe(false);
  });
});

describe("isPromptReply", () => {
  it("accepts the prompt of a supported site", () => {
    expect(isPromptReply({ service: "claude", text: "" })).toBe(true);
  });

  it.each([
    ["a site Algol cannot paste into", { service: "perplexity", text: "x" }],
    ["a reply without text", { service: "claude" }],
    ["no reply", undefined],
    ["a string", "claude"],
  ])("rejects %s", (_, value) => {
    expect(isPromptReply(value)).toBe(false);
  });
});

describe("sendMessage", () => {
  it("turns the null that Chrome delivers for an empty reply into undefined", async () => {
    vi.spyOn(fakeBrowser.runtime, "sendMessage").mockResolvedValue(null as never);
    await expect(sendMessage({ type: "getDraft" })).resolves.toBeUndefined();
  });

  it("passes a reply through", async () => {
    const draft = { text: "hello", savedAt: 1 };
    vi.spyOn(fakeBrowser.runtime, "sendMessage").mockResolvedValue(draft as never);
    await expect(sendMessage({ type: "getDraft" })).resolves.toEqual(draft);
  });
});

describe("isOwnMessage for the popup's messages", () => {
  it.each([
    ["readTab without a tab id", { type: "readTab" }],
    ["readTab with a text tab id", { type: "readTab", tabId: "3" }],
    ["switchTab without an index", { type: "switchTab", tabId: 3, target: "gemini" }],
    [
      "switchTab to a site Algol cannot paste into",
      { type: "switchTab", tabId: 3, index: 0, target: "grok" },
    ],
    ["switchTab without a target", { type: "switchTab", tabId: 3, index: 0 }],
  ])("rejects %s", (_, message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(false);
  });
});

describe("isOwnMessage for page signals", () => {
  it.each([
    { type: "pageSignal", signal: { kind: "error" } },
    { type: "pageSignal", signal: { kind: "limit", resetAt: 1_000 } },
    { type: "pageSignal", signal: { kind: "warning", resetAt: 1_000, remaining: 0 } },
    { type: "answered" },
  ])("accepts %j", (message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(true);
  });

  it.each([
    ["no signal", { type: "pageSignal" }],
    ["an unknown kind", { type: "pageSignal", signal: { kind: "down" } }],
    [
      "a reset time that is not a number",
      { type: "pageSignal", signal: { kind: "limit", resetAt: "3pm" } },
    ],
    [
      "a reset time that is not finite",
      { type: "pageSignal", signal: { kind: "limit", resetAt: Infinity } },
    ],
    ["a negative count", { type: "pageSignal", signal: { kind: "warning", remaining: -1 } }],
    [
      "a count that is not whole",
      { type: "pageSignal", signal: { kind: "warning", remaining: 1.5 } },
    ],
    ["page text", { type: "pageSignal", signal: { kind: "error", text: "Something went wrong" } }],
    ["a signal that is not an object", { type: "pageSignal", signal: "error" }],
  ])("rejects %s", (_, message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(false);
  });
});
