import { defineConfig } from "vitest/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ["**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: [
        // Entrypoints only wire modules together; their logic lives in tested modules.
        "src/entrypoints/**",
        // Type-only files contain no runtime code.
        "src/**/types.ts",
        // happy-dom has no editing commands; the e2e tests insert and copy text on every site page.
        "src/ui/edit.ts",
      ],
      thresholds: { lines: 95, branches: 95, functions: 95, statements: 95 },
    },
  },
});
