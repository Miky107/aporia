// Engine chunks the figure loads on demand: three.js, d3 and the scene-3d engine. They ship as classic IIFE scripts that
// set a global (`THREE`, `d3`, `__aporiaSpace3d`), not as ESM split chunks: the inlined widget document has no base URL
// to resolve relative imports against, and a cross-origin `import()` would need CORS from wherever the assets live.
// A classic `<script src>` from `assetsBase` only needs the origin in the CSP `resourceDomains`; over stdio, where no
// origin serves files, the chunk is read as an MCP resource (`ui://aporia/assets/<file>`) and injected as an inline
// script, which the host's default `script-src 'unsafe-inline'` allows. When neither works the figure degrades (3D to
// its table, sandboxes to their fallback text).
import type * as StageAPI from "@aporia/scene-stage";
import type * as SpatialAPI from "@aporia/scene-stage/spatial";
import type * as MathAPI from "@aporia/scene-stage/math";
import type { Space3dEngine } from "@aporia/scene-3d";

import { ASSET_URI_PREFIX } from "../../../src/shared/types.js";
import type { SandboxScripts } from "./sandbox/host.js";
import type { ScriptSource } from "./sandbox/srcdoc.js";
import { isSpace3dEngine } from "./space3d.js";

export type AssetName = "three" | "d3" | "space3d" | "stage" | "math" | "stage3d";
export type SandboxLib = Exclude<AssetName, "space3d">;

/** File names under `dist/widget/assets/` by chunk, injected by scripts/build-widget.ts. */
declare const __APORIA_ASSETS__: Readonly<Partial<Record<AssetName, string>>> | undefined;
/** Source of the in-sandbox runtime (engines/sandbox/runtime.ts as an IIFE), injected by the build. */
declare const __APORIA_ASSET_PARTS__: Readonly<Record<string, readonly string[]>> | undefined;
declare const __APORIA_SANDBOX_RUNTIME__: string | undefined;

/** Global the space3d chunk (engines/space3d-chunk.ts) assigns the engine to. */
export const SPACE3D_GLOBAL = "__aporiaSpace3d";

/** Where chunks come from: an HTTP origin (`ShowMeta.assetsBase`), else MCP resource reads (stdio). */
export interface AssetSource {
  readonly base?: string;
  readonly read?: (uri: string) => Promise<string | undefined>;
}

const manifest = (): Readonly<Partial<Record<AssetName, string>>> =>
  typeof __APORIA_ASSETS__ === "undefined" ? {} : __APORIA_ASSETS__;

/** The built file of a chunk, when the build produced it. O(1). */
export const assetFile = (name: AssetName): string | undefined => manifest()[name];

/** The origin chunks load from, for the CSP of nested documents; undefined for inline scripts. O(1). */
export function originOf(base: string | undefined): string | undefined {
  if (!base) return undefined;
  try {
    return new URL(base).origin;
  } catch {
    return undefined;
  }
}

/** How to load one chunk: by URL under `base`, else its text read as a resource; undefined when neither works. */
export async function scriptSource(
  name: AssetName,
  source: AssetSource,
): Promise<ScriptSource | undefined> {
  const file = assetFile(name);
  if (!file) return undefined;
  if (source.base)
    return { src: new URL(file, source.base.endsWith("/") ? source.base : `${source.base}/`).href };
  const parts =
    typeof __APORIA_ASSET_PARTS__ === "undefined"
      ? [file]
      : (__APORIA_ASSET_PARTS__[file] ?? [file]);
  const text = await readParts(parts, source);
  return text ? { text } : undefined;
}

/** Runs a classic script in `doc`; resolves once it ran. O(1) plus the script's own cost. */
export function runScript(doc: Document, s: ScriptSource): Promise<void> {
  const script = doc.createElement("script");
  if ("text" in s) {
    script.textContent = s.text;
    doc.head.append(script);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    script.addEventListener("load", () => {
      resolve();
    });
    script.addEventListener("error", () => {
      reject(new Error(`could not load ${s.src}`));
    });
    script.src = s.src;
    doc.head.append(script);
  });
}

const running = new Map<AssetName, Promise<boolean>>();

/** Loads a chunk into the widget document once; resolves false when it could not. O(1) after the first call. */
export function loadChunk(
  name: AssetName,
  source: AssetSource,
  doc: Document = document,
): Promise<boolean> {
  const pending = running.get(name);
  if (pending) return pending;
  const run = scriptSource(name, source)
    .then(async (s) => {
      if (!s) return false;
      await runScript(doc, s);
      return true;
    })
    .catch(() => false);
  running.set(name, run);
  void run.then((ok) => {
    if (!ok) running.delete(name);
  });
  return run;
}

/** The scene-3d engine (three.js first, then the engine chunk), or undefined when it cannot load. */
export async function loadSpace3d(
  source: AssetSource,
  doc: Document = document,
): Promise<Space3dEngine | undefined> {
  const ready =
    (await loadChunk("three", source, doc)) && (await loadChunk("space3d", source, doc));
  const engine: unknown = ready
    ? (globalThis as Record<string, unknown>)[SPACE3D_GLOBAL]
    : undefined;
  return isSpace3dEngine(engine) ? engine : undefined;
}

const SANDBOX_LIBS: readonly SandboxLib[] = ["three", "d3", "stage", "math", "stage3d"];
export const isSandboxLib = (v: unknown): v is SandboxLib => SANDBOX_LIBS.includes(v as SandboxLib);

/** Scripts for a sandboxed program: the bundled runtime and the libraries it asked for. Undefined without a runtime. */
export async function sandboxScripts(
  libs: readonly SandboxLib[],
  source: AssetSource,
): Promise<SandboxScripts | undefined> {
  const runtime =
    typeof __APORIA_SANDBOX_RUNTIME__ === "string" ? __APORIA_SANDBOX_RUNTIME__ : undefined;
  if (!runtime) return undefined;
  const entries = await Promise.all(
    libs.map(async (lib) => [lib, await scriptSource(lib, source)] as const),
  );
  const loaded = entries.flatMap(([lib, s]) => (s ? [[lib, s] as const] : []));
  const origin = originOf(source.base);
  return {
    runtime: { text: runtime },
    libs: Object.fromEntries(loaded),
    ...(origin === undefined ? {} : { scriptOrigin: origin }),
  };
}

export interface StageLibraries {
  readonly stage: typeof StageAPI;
  readonly math?: typeof MathAPI;
  readonly spatial?: typeof SpatialAPI;
}
export async function loadStage(
  source: AssetSource,
  math: boolean,
  doc: Document = document,
  spatial = false,
): Promise<StageLibraries> {
  if (!(await loadChunk("stage", source, doc))) throw new Error("stage library could not load");
  const loaded = globalThis as unknown as {
    __aporiaStage: StageLibraries["stage"];
    __aporiaMath?: StageLibraries["math"];
    __aporiaStage3d?: StageLibraries["spatial"];
  };
  if (typeof loaded.__aporiaStage.mountStage !== "function")
    throw new Error("invalid stage library");
  if (math) await requireChunk("math", source, doc);
  if (spatial) await requireChunk("stage3d", source, doc);
  return {
    stage: loaded.__aporiaStage,
    ...(loaded.__aporiaStage3d ? { spatial: loaded.__aporiaStage3d } : {}),
    ...(loaded.__aporiaMath ? { math: loaded.__aporiaMath } : {}),
  };
}

async function readParts(
  parts: readonly string[],
  source: AssetSource,
): Promise<string | undefined> {
  const loaded: string[] = [];
  for (const part of parts) {
    const text = await source.read?.(`${ASSET_URI_PREFIX}${part}`).catch(() => undefined);
    if (text === undefined) return undefined;
    loaded.push(text);
  }
  return loaded.join("");
}

async function requireChunk(name: AssetName, source: AssetSource, doc: Document): Promise<void> {
  if (!(await loadChunk(name, source, doc))) throw new Error(`${name} library could not load`);
}
