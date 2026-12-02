import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The reviewed permission contract. Adding a permission means changing this list.
const PERMISSIONS = ["alarms", "storage"];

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

  it("declares an action for the badge", () => {
    expect(manifest.action).toMatchObject({
      default_title: "Algol",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    });
  });

  it("requests exactly the reviewed permissions", () => {
    expect(manifest.permissions).toEqual(PERMISSIONS);
  });

  it("has no host permissions and no content scripts", () => {
    expect(manifest).not.toHaveProperty("host_permissions");
    expect(manifest).not.toHaveProperty("content_scripts");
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
