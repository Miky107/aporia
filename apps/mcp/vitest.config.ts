import { defineConfig } from "vitest/config";

// Server (src/) and widget (widget/) tests; DOM tests opt into jsdom per file.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "widget/**/*.test.ts", "scripts/**/*.test.ts"],
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      reportsDirectory: "node_modules/.coverage",
      include: ["src/**/*.ts", "widget/**/*.ts"],
      exclude: [
        "**/*.test.ts",
        "src/main.ts",
        "src/shared/types.ts",
        "src/**/types.ts",
        "src/ports/**",
      ],
    },
  },
});
