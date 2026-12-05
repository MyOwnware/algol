// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPromptBox, isPromptBox, lastUserMessage } from "@/rescue/page";
import { siteForUrl, siteMatches, sites } from "@/sites/site";

function load(name: string): void {
  const html = readFileSync(join(import.meta.dirname, `../fixtures/sites/${name}.html`), "utf8");
  document.documentElement.innerHTML = new DOMParser().parseFromString(
    html,
    "text/html",
  ).documentElement.innerHTML;
}

describe("siteForUrl", () => {
  it.each([
    ["https://chatgpt.com/c/123", "chatgpt"],
    ["https://claude.ai/new", "claude"],
    ["https://gemini.google.com/app", "gemini"],
  ])("finds the site of %s", (url, service) => {
    expect(siteForUrl(url)?.service).toBe(service);
  });

  it.each([
    ["another site", "https://example.com/"],
    ["a look-alike host", "https://chatgpt.com.example.com/"],
    ["plain http", "http://claude.ai/"],
    ["an invalid URL", "not a url"],
    ["no URL", undefined],
  ])("finds nothing for %s", (_, url) => {
    expect(siteForUrl(url)).toBeUndefined();
  });
});

it("opens each site's new chat on its own origin", () => {
  for (const site of sites) expect(new URL(site.newChatUrl).origin).toBe(site.origin);
});

it("matches each site's whole origin and nothing else", () => {
  expect(siteMatches).toEqual([
    "https://chatgpt.com/*",
    "https://claude.ai/*",
    "https://gemini.google.com/*",
  ]);
});

describe.each([
  ["chatgpt", "chatgpt"],
  ["chatgpt-signed-out", "chatgpt"],
  ["claude", "claude"],
  ["gemini", "gemini"],
])("the %s page", (fixture, service) => {
  const site = sites.find((s) => s.service === service);
  if (site === undefined) throw new Error(`No site ${service}`);

  it("has a prompt box that the selectors find", () => {
    load(fixture);
    const box = findPromptBox(site);
    expect(box?.matches('[contenteditable="true"], textarea')).toBe(true);
    expect(isPromptBox(site, box ?? null)).toBe(true);
  });

  it("has a user message that the selectors find", () => {
    load(fixture);
    expect(lastUserMessage(site)?.trim()).toBe("lorem");
  });
});
