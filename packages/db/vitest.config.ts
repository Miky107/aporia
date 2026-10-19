import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Starts one pgvector container for the whole run; unit tests ignore it.
    globalSetup: ["./src/testing/global-setup.ts"],
    hookTimeout: 180_000,
    testTimeout: 30_000,
  },
});
