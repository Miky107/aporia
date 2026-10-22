import { defineConfig } from "tsup";

// One ESM file for the server: workspace packages are bundled in, npm dependencies stay external. clean is off because
// dist/widget is written by the widget build, and tsup would otherwise delete it.
export default defineConfig({
  entry: { main: "src/main.ts" },
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  clean: false,
  dts: false,
  sourcemap: true,
  splitting: false,
  noExternal: [/^@aporia\//],
  banner: { js: "#!/usr/bin/env node" },
});
