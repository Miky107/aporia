import { defineConfig } from "tsup";

// The 3D engine is its own lazy chunk: `three` is bundled (tree-shaken) so hosts load it only when a scene has a space3d.
export default defineConfig({
  entry: ["src/index.ts", "src/kernel.ts"],
  format: ["esm"],
  minify: true,
  treeshake: true,
  sourcemap: false,
  dts: false,
  clean: true,
  noExternal: ["three"],
  external: ["@aporia/core", "zod", /generated/],
});
