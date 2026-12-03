import { describe, expect, it } from "vitest";
import { isOwnMessage } from "@/core/messages";

const OWN = "own-extension-id";

describe("isOwnMessage", () => {
  it("accepts a refresh message from our own extension", () => {
    expect(isOwnMessage({ type: "refresh" }, { id: OWN }, OWN)).toBe(true);
  });

  it.each([
    ["another extension", { id: "other" }],
    ["a sender without an id", {}],
  ])("rejects a message from %s", (_, sender) => {
    expect(isOwnMessage({ type: "refresh" }, sender, OWN)).toBe(false);
  });

  it.each([
    ["an unknown type", { type: "delete" }],
    ["null", null],
    ["a string", "refresh"],
  ])("rejects %s", (_, message) => {
    expect(isOwnMessage(message, { id: OWN }, OWN)).toBe(false);
  });
});
