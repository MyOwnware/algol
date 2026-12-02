import { defineConfig } from "wxt";
import { services } from "./src/core/services";

// Host access is limited to the exact status feed URLs the background polls.
const feedUrls = [...new Set(services.flatMap(({ feed }) => (feed ? [feed.url] : [])))];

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
    name: "Algol",
    description:
      "Shows whether AI chat services are working and moves your unsent prompt to a working one.",
    version: "0.1.0",
    permissions: ["alarms", "storage"],
    host_permissions: feedUrls,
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
