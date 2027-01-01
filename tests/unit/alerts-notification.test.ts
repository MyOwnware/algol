import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { alertNotification, alertTarget } from "@/alerts/notification";
import { t } from "@/core/i18n";
import { getMessage } from "../helpers/messages";

beforeEach(() => {
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

describe("alertNotification", () => {
  it("says the limit has reset", () => {
    const { id, title, message } = alertNotification("claude", "limit");
    expect(id).toBe("limit:claude");
    expect(t(title)).toBe("Your Claude limit has reset");
    expect(t(message)).toBe("You can send messages to Claude again.");
  });

  it("says an AI is down or back", () => {
    expect(t(alertNotification("chatgpt", "down").title)).toBe("ChatGPT is down");
    expect(t(alertNotification("chatgpt", "back").title)).toBe("ChatGPT is back");
  });
});

describe("alertTarget", () => {
  it("opens a new chat for a reset limit or an AI that is back", () => {
    expect(alertTarget("limit:claude")).toBe("https://claude.ai/new");
    expect(alertTarget("back:gemini")).toBe("https://gemini.google.com/app");
    expect(alertTarget("back:perplexity")).toBe("https://www.perplexity.ai/");
  });

  it("opens the status page for an outage", () => {
    expect(alertTarget("down:chatgpt")).toBe("https://status.openai.com/");
  });

  it("opens nothing for a notification that is not Algol's", () => {
    expect(alertTarget("limit:unknown")).toBeUndefined();
    expect(alertTarget("other:claude")).toBeUndefined();
  });
});
