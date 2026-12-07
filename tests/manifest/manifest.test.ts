import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The reviewed permission contract. Adding a permission or a site means changing these lists.
const PERMISSIONS = ["alarms", "storage"];
const OPTIONAL_PERMISSIONS = ["notifications"];
const CHAT_SITES = ["https://chatgpt.com/*", "https://claude.ai/*", "https://gemini.google.com/*"];

const target = process.env.TARGET_BROWSER;
if (target !== "chrome" && target !== "firefox") {
  throw new Error('Set TARGET_BROWSER to "chrome" or "firefox".');
}

const manifest = JSON.parse(
  readFileSync(new URL(`../../.output/${target}-mv3/manifest.json`, import.meta.url), "utf8"),
) as Record<string, unknown>;

describe(`${target} manifest`, () => {
  it("is Manifest V3", () => {
    expect(manifest.manifest_version).toBe(3);
  });

  it("takes its name and description from the English messages", () => {
    expect(manifest).toMatchObject({
      name: "__MSG_extName__",
      description: "__MSG_extDescription__",
      default_locale: "en",
    });
  });

  it("declares an action for the badge and the popup", () => {
    expect(manifest.action).toMatchObject({
      default_title: "Algol",
      default_popup: "popup.html",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    });
  });

  it("opens the settings page in a tab", () => {
    expect(manifest.options_ui).toEqual({ page: "options.html", open_in_tab: true });
    expect(manifest).not.toHaveProperty("options_page");
  });

  it("requests exactly the reviewed permissions", () => {
    expect(manifest.permissions).toEqual(PERMISSIONS);
  });

  it("asks for notifications only as an optional permission", () => {
    expect(manifest.optional_permissions).toEqual(OPTIONAL_PERMISSIONS);
  });

  it("has no host permissions", () => {
    expect(manifest).not.toHaveProperty("host_permissions");
  });

  it("runs one content script on the three chat sites, in the top frame only", () => {
    expect(manifest.content_scripts).toEqual([
      {
        matches: CHAT_SITES,
        all_frames: false,
        run_at: "document_idle",
        js: ["content-scripts/chat.js"],
      },
    ]);
  });

  it("offers one keyboard shortcut, Alt+Shift+S, to move the prompt", () => {
    expect(manifest.commands).toEqual({
      "switch-prompt": {
        suggested_key: { default: "Alt+Shift+S" },
        description: "__MSG_commandSwitch__",
      },
    });
  });

  if (target === "firefox") {
    it("declares the Gecko id and that no data is collected", () => {
      expect(manifest.browser_specific_settings).toMatchObject({
        gecko: { id: "algol@myownware", data_collection_permissions: { required: ["none"] } },
      });
    });
  } else {
    it("has no Gecko settings", () => {
      expect(manifest).not.toHaveProperty("browser_specific_settings");
    });
  }
});
