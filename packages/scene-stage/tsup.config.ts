import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts", "src/math/index.ts", "src/prepare.ts", "src/spatial/index.ts"],
  format: ["esm"],
  minify: true,
  sourcemap: false,
  dts: false,
  clean: true,
  external: [
    "@aporia/core",
    "@aporia/scene-runtime",
    "@aporia/scene-3d",
    "three",
    "zod",
    "@mathjax/src",
    "@mathjax/mathjax-newcm-font",
  ],
});
