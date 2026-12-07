import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  manifestVersion: 3,
  zip: {
    // Allowlist, so local files outside git never end up in the sources ZIP sent to Mozilla.
    includeSources: [
      "src/**",
      "public/**",
      ".nvmrc",
      "package.json",
      "package-lock.json",
      "tsconfig.json",
      "wxt.config.ts",
      "LICENSE",
      "README.md",
    ],
  },
  manifest: ({ browser }) => ({
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
    version: "0.1.0",
    permissions: ["alarms", "storage"],
    // Asked for only when the user turns on an alert in Settings.
    optional_permissions: ["notifications"],
    commands: {
      "switch-prompt": {
        suggested_key: { default: "Alt+Shift+S" },
        description: "__MSG_commandSwitch__",
      },
    },
    // WXT adds "action" only for a popup; the badge needs it without one.
    action: {
      default_title: "Algol",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    },
    // Chrome warns about unknown manifest keys, so Gecko settings go to Firefox only.
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "algol@myownware",
          // 140 is the first Firefox version that supports data_collection_permissions.
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
      },
    }),
  }),
});
