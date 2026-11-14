// Where the resvg rasterizer's WebAssembly comes from. A Node install resolves it from the installed package; the
// single-file build (src/compiled.ts) embeds the file and registers that copy before the server starts.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

export type WasmSource = () => Uint8Array;

const installedPackage: WasmSource = () =>
  readFileSync(createRequire(import.meta.url).resolve("@resvg/resvg-wasm/index_bg.wasm"));

let source: WasmSource = installedPackage;

/** Replaces the source; call before the first preview, because the rasterizer starts once. O(1). */
export function useResvgWasm(next: WasmSource): void {
  source = next;
}

/** The rasterizer's bytes from the registered source. O(size of the module). */
export const resvgWasm = (): Uint8Array => source();
