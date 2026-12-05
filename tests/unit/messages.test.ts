import { describe, expect, it } from "vitest";
import { isOwnMessage } from "@/core/messages";

const OWN = "own-extension-id";

describe("isOwnMessage", () => {
  it.each([
    { type: "refresh" },
    { type: "saveDraft", text: "hello" },
    { type: "getDraft" },
    { type: "dismissDraft" },
    { type: "deleteDraft" },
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
