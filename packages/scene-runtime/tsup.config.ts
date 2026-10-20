import { defineConfig } from "tsup";

// Size budget: 90 kB minified (raised from 60 kB for the R-11 engine; enforced in src/scene/quality.test.ts) (the package's own code). The contract catalog and zod belong to
// `@aporia/core`; they stay external here. Run `SELF_CONTAINED=1 pnpm build` to bundle the catalog data too.
const selfContained = process.env["SELF_CONTAINED"] === "1";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  minify: true,
  sourcemap: false,
  dts: false,
  clean: true,
  external: selfContained ? ["@aporia/core", "zod"] : ["@aporia/core", "zod", /generated/],
});
