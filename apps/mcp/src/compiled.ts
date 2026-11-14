// Entry of the single-file executable (`bun build --compile`, scripts/build-binary.ts); Node keeps using src/main.ts.
// Two things differ from the Node bundle, and both happen here before the server module is evaluated:
// - zod is evaluated first and the server is imported dynamically. Bundled statically, the MCP SDK's top-level
//   `z.lazy(...)` runs before zod's classes exist ("ZodLazy is not a constructor"), the same failure the esbuild
//   bundle avoids by keeping zod external.
// - The resvg WebAssembly is embedded with `with { type: "file" }` (bun's documented embedding) and registered,
//   because the executable has no node_modules to resolve it from.
import "zod";
import { readFileSync } from "node:fs";
import wasmPath from "@resvg/resvg-wasm/index_bg.wasm" with { type: "file" };
import { useResvgWasm } from "./preview/resvg-wasm.js";

useResvgWasm(() => readFileSync(wasmPath));
await import("./main.js");
