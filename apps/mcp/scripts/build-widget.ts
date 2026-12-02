// Builds the MCP Apps figure view into dist/widget/ (`pnpm --dir apps/mcp build:widget`):
//   figure.html                 a self-contained document: a visible boot/error fallback plus one inlined ES module,
//                               so a host renders the view from the resource text alone.
//   assets/<chunk>-<hash>.js    engine chunks as classic IIFE scripts that set a global: three (`THREE`), d3 (`d3`) and
//                               the scene-3d engine (`__aporiaSpace3d`, which reads three from `THREE`).
//
// Why 3D works over stdio without loosening the CSP: a host renders a view under a CSP whose script-src allows inline
// scripts plus only the origins in `resourceDomains`. Over stdio there is no origin, so the figure never fetches a
// chunk: it reads `ui://aporia/assets/<file>` as an MCP resource (registered by src/ui/index.ts from dist/widget/assets)
// through the host and runs the text as an inline classic script. Over HTTP the server sets `assetsBase`, its origin is
// the one resource domain, and the chunk loads by `<script src>`. Chunks are IIFEs, not ESM split chunks, because an
// inlined document has no base URL for relative imports and a cross-origin `import()` would also need CORS. The chunk
// file names (`__APORIA_ASSETS__`) and the sandbox runtime (`__APORIA_SANDBOX_RUNTIME__`, inlined into each sandbox
// document) are fixed at build time. three.js and d3 never enter figure.html.
//
// Budget: figure.html must stay under BUDGET bytes gzipped, or the build fails. It is gzip, not raw, because the two
// libraries every figure needs carry zod (about 190 kB minified, via @modelcontextprotocol/ext-apps and the generated
// scene schemas of @aporia/core) and the MCP SDK (about 140 kB), which no widget code can shed.
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { build, type BuildOptions, type Plugin } from "esbuild";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist", "widget");
const ASSETS = join(OUT, "assets");
/** Gzipped bytes figure.html must stay under. */
const BUDGET = 300 * 1024;
const RESOURCE_PART = 512 * 1024;

type AssetName = "three" | "d3" | "space3d" | "stage" | "math" | "stage3d";

interface Chunk {
  readonly name: AssetName;
  readonly options: BuildOptions;
}

interface Output {
  readonly label: string;
  readonly text: string;
}

const COMMON: BuildOptions = {
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
  target: "es2022",
  logLevel: "silent",
};

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Resolves bare `three` to the global the three chunk sets, so the engine chunk carries no second copy. */
const threeFromGlobal: Plugin = {
  name: "three-from-global",
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: "three", namespace: "three-global" }));
    b.onLoad({ filter: /.*/, namespace: "three-global" }, () => ({
      contents: "module.exports = globalThis.THREE;",
      loader: "js",
    }));
  },
};

/**
 * zod re-exports all ~50 of its error locales as `z.locales`, which no bundler can drop behind a namespace import
 * (about 260 kB minified). Nothing in a widget switches zod's locale and zod itself only installs English, so the
 * locales index resolves to English alone.
 */
const zodEnglishOnly: Plugin = {
  name: "zod-english-only",
  setup(b) {
    b.onResolve({ filter: /^\.\.\/locales\/index\.js$/ }, (args) =>
      /[\\/]zod[\\/]v4[\\/]/.test(args.importer)
        ? {
            path: join(dirname(args.importer), "..", "locales", "index.js"),
            namespace: "zod-locales",
          }
        : undefined,
    );
    b.onLoad({ filter: /.*/, namespace: "zod-locales" }, (args) => ({
      contents: 'export { default as en } from "./en.js";',
      resolveDir: dirname(args.path),
      loader: "js",
    }));
  },
};

/** Bundles one entry in memory and returns its text. */
async function bundle(options: BuildOptions): Promise<string> {
  const result = await build({
    ...COMMON,
    ...options,
    plugins: [zodEnglishOnly, ...(options.plugins ?? [])],
  });
  const file = result.outputFiles?.[0];
  if (!file) throw new Error("esbuild produced no output");
  return file.text;
}

const reexport = (pkg: string, globalName: string): BuildOptions => ({
  stdin: { contents: `export * from "${pkg}";`, resolveDir: ROOT, loader: "js" },
  format: "iife",
  globalName,
});

const CHUNKS: readonly Chunk[] = [
  { name: "stage", options: reexport("@aporia/scene-stage", "__aporiaStage") },
  {
    name: "stage3d",
    options: {
      ...reexport("@aporia/scene-stage/spatial", "__aporiaStage3d"),
    },
  },
  { name: "math", options: reexport("@aporia/scene-stage/math", "__aporiaMath") },
  { name: "three", options: reexport("three", "THREE") },
  { name: "d3", options: reexport("d3", "d3") },
  {
    name: "space3d",
    options: {
      entryPoints: [join(ROOT, "widget/figure/engines/space3d-chunk.ts")],
      format: "iife",
      plugins: [threeFromGlobal],
    },
  },
];

const VIEWS = [
  { file: "figure.html", entry: "widget/figure/main.ts", title: "Aporia figure" },
] as const;

/** `<chunk>-<first 8 hex of sha256>.js`, so a host cache never serves a stale chunk. O(text). */
const hashedName = (name: string, text: string): string =>
  `${name}-${createHash("sha256").update(text).digest("hex").slice(0, 8)}.js`;

/** Builds one chunk; the 3D engine alone may be missing, and then 3D figures fall back to their table. */
async function buildChunk(chunk: Chunk): Promise<readonly [AssetName, Output] | undefined> {
  try {
    const text = await bundle(chunk.options);
    const file = hashedName(chunk.name, text);
    await writeFile(join(ASSETS, file), text);
    return [chunk.name, { label: `assets/${file}`, text }];
  } catch (error) {
    if (chunk.name !== "space3d") throw error;
    console.warn(`WARN space3d chunk skipped, 3D figures will show their table: ${message(error)}`);
    return undefined;
  }
}

/**
 * Makes code safe inside an inline `<script>`: `</script` would close it early and `<!--` can make the HTML parser skip
 * the real end tag. In a module both only occur in string, template or regex literals, where `\x3C` reads as `<`. O(text).
 */
const inlineSafe = (js: string): string => js.replace(/<(?=!--|\/script)/gi, "\\x3C");

function page(title: string, js: string): string {
  const boot = [
    '<style id="aporia-boot-style">html,body{margin:0;background:transparent;color:#a9b3bc;font:14px/1.5 system-ui,sans-serif}',
    "#aporia-boot{min-height:220px;display:grid;place-items:center;padding:24px;text-align:center}</style>",
    '<div id="aporia-boot" role="status">Loading figure…</div>',
    '<script>(()=>{const show=e=>{const n=document.getElementById("aporia-boot");if(!n)return;',
    'n.setAttribute("role","alert");n.textContent=`The figure could not start: ${e?.message||e?.reason?.message||String(e?.reason||e)}`};',
    'addEventListener("error",show);addEventListener("unhandledrejection",show)})()</script>',
  ].join("");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">',
    `<title>${title}</title></head><body>${boot}<script type="module">${inlineSafe(js)}</script></body></html>\n`,
  ].join("");
}

/** Bundles the view with the chunk names and sandbox runtime defined, and writes them. */
async function buildViews(define: Record<string, string>): Promise<Output[]> {
  return Promise.all(
    VIEWS.map(async (v) => {
      const js = await bundle({ entryPoints: [join(ROOT, v.entry)], format: "esm", define });
      const text = page(v.title, js);
      await writeFile(join(OUT, v.file), text);
      return { label: v.file, text };
    }),
  );
}

/** Orca receives a standalone page with no MCP connection and scripts disallowed from fetching chunks. */
async function buildOrca(define: Record<string, string>): Promise<void> {
  const js = await bundle({
    entryPoints: [join(ROOT, "widget/figure/orca.ts")],
    format: "iife",
    define,
  });
  await writeFile(join(OUT, "orca.js.gz"), gzipSync(js, { level: 9 }));
}

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} kB`;

interface Sized extends Output {
  readonly raw: number;
  readonly gzip: number;
}

const sized = (o: Output): Sized => ({
  ...o,
  raw: Buffer.byteLength(o.text),
  gzip: gzipSync(o.text, { level: 9 }).byteLength,
});

function report(outputs: readonly Sized[]): void {
  for (const o of outputs)
    console.log(
      `${o.label.padEnd(30)} ${kb(o.raw).padStart(10)} raw ${kb(o.gzip).padStart(10)} gzip`,
    );
}

async function main(): Promise<void> {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(ASSETS, { recursive: true });
  const chunks = (await Promise.all(CHUNKS.map(buildChunk))).filter((c) => c !== undefined);
  const manifest = Object.fromEntries(
    chunks.map(([name, o]) => [name, o.label.slice("assets/".length)]),
  );
  const parts = await resourceParts(chunks);
  const runtime = await bundle({
    entryPoints: [join(ROOT, "widget/figure/engines/sandbox/runtime.ts")],
    format: "iife",
  });
  const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8")) as { version: string };
  const define = {
    __APORIA_VERSION__: JSON.stringify(pkg.version),
    __APORIA_ASSETS__: JSON.stringify(manifest),
    __APORIA_ASSET_PARTS__: JSON.stringify(parts),
    __APORIA_SANDBOX_RUNTIME__: JSON.stringify(runtime),
  };
  const [views] = await Promise.all([buildViews(define), buildOrca(define)]);
  const outputs = [
    ...views,
    { label: "sandbox runtime (inlined)", text: runtime },
    ...chunks.map(([, o]) => o),
  ].map(sized);
  report(outputs);
  const figure = outputs.find((o) => o.label === "figure.html");
  if (!figure || figure.gzip > BUDGET)
    throw new Error(
      `figure.html is ${kb(figure?.gzip ?? 0)} gzipped, over the ${kb(BUDGET)} budget`,
    );
  console.log(
    `widget written to ${OUT}; figure.html is ${kb(figure.gzip)} gzipped of a ${kb(BUDGET)} budget`,
  );
}

main().catch((error: unknown) => {
  console.error(`build-widget failed: ${message(error)}`);
  process.exitCode = 1;
});

/** Bound each MCP response; SDK stdio readers enforce a 10 MiB message ceiling. */
async function resourceParts(
  chunks: readonly (readonly [AssetName, Output])[],
): Promise<Record<string, string[]>> {
  const result: Record<string, string[]> = {};
  for (const [, o] of chunks) {
    if (Buffer.byteLength(o.text) < RESOURCE_PART * 2) continue;
    const file = o.label.slice("assets/".length),
      parts: string[] = [];
    // Split by code units and join before execution; even surrogate pairs reconstruct exactly.
    for (let i = 0; i < o.text.length; i += RESOURCE_PART / 2) {
      const name = file.replace(/\.js$/, `-part-${String(parts.length)}.js`);
      await writeFile(join(ASSETS, name), o.text.slice(i, i + RESOURCE_PART / 2));
      parts.push(name);
    }
    result[file] = parts;
  }
  return result;
}
