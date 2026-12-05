import { describe, expect, it } from "vitest";
import {
  MAX_DRAFT_LENGTH,
  capDraft,
  containsDraft,
  isSent,
  sameDraft,
  shouldOffer,
  type Draft,
} from "@/rescue/draft";

const draft: Draft = { text: "line one\nline two", savedAt: 0, dismissed: false };

describe("capDraft", () => {
  it("keeps a draft up to the limit", () => {
    const text = "a".repeat(MAX_DRAFT_LENGTH);
    expect(capDraft(text)).toBe(text);
  });

  it("keeps the first 100,000 characters of a longer draft", () => {
    const text = "a".repeat(MAX_DRAFT_LENGTH) + "b";
    expect(capDraft(text)).toBe("a".repeat(100_000));
  });
});

describe("isSent", () => {
  it.each([
    ["the same text", "line one\nline two"],
    ["the lines as blocks without a line break", "line oneline two"],
    ["extra spaces and line breaks", "  line one\n\n  line two \n"],
    ["a label before the text", "You said line one line two"],
  ])("is true when the message has %s", (_, message) => {
    expect(isSent(draft.text, message)).toBe(true);
  });

  it.each([
    ["another text", "something else"],
    ["only the start of the draft", "line one"],
    ["text after the draft", "line one line two and more"],
  ])("is false when the message has %s", (_, message) => {
    expect(isSent(draft.text, message)).toBe(false);
  });

  it("never treats a blank draft as sent", () => {
    expect(isSent(" \n", "anything")).toBe(false);
  });
});

describe("shouldOffer", () => {
  it.each([
    ["is empty", " \n"],
    ["holds other text", "something else"],
    ["holds only the start of the draft", "line one"],
  ])("offers a draft when the prompt box %s", (_, box) => {
    expect(shouldOffer(draft, box)).toBe(true);
  });

  it.each([
    ["there is no draft", undefined, ""],
    ["the draft was dismissed", { ...draft, dismissed: true }, ""],
    ["the draft is blank", { ...draft, text: " \n" }, ""],
    ["the box holds the draft", draft, "line one\nline two"],
    ["the box holds the draft laid out differently", draft, "  line one  line two\n"],
    ["the box holds the draft and more", draft, "line one\nline two\nline three"],
  ])("does not offer when %s", (_, value, box) => {
    expect(shouldOffer(value, box)).toBe(false);
  });
});

describe("containsDraft", () => {
  it("finds the draft anywhere in the text, whatever the whitespace", () => {
    expect(containsDraft("You said line one\n\n line two. Answer…", draft.text)).toBe(true);
  });

  it("does not find a draft that is not there", () => {
    expect(containsDraft("line one only", draft.text)).toBe(false);
  });

  it("never finds a blank draft", () => {
    expect(containsDraft("anything", " ")).toBe(false);
  });
});

describe("sameDraft", () => {
  it("treats text that differs only in whitespace as the same draft", () => {
    expect(sameDraft("line one\nline two", " line one\n\nline two\n")).toBe(true);
  });

  it("treats other text as a new draft", () => {
    expect(sameDraft("line one\nline two", "line one\nline two!")).toBe(false);
  });
});
