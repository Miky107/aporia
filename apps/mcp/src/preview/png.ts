import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolveColorMixes } from "./colors.js";
import { FALLBACK } from "../../widget/shared/theme.js";
import { initWasm, Resvg } from "@resvg/resvg-wasm";

export { FALLBACK as previewPalette };

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm"));
let ready: Promise<void> | undefined;
const FONT_FILES = [
  "/System/Library/Fonts/Supplemental/Arial.ttf",
  "/System/Library/Fonts/Supplemental/Courier New.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
  `${process.env["WINDIR"] ?? "C:/Windows"}/Fonts/arial.ttf`,
  `${process.env["WINDIR"] ?? "C:/Windows"}/Fonts/cour.ttf`,
];

/** Portable WASM rasterizer. Resolve CSS variables to the runtime's theme fallbacks. */
export async function previewPng(
  svg: string,
  theme: "light" | "dark" = "light",
): Promise<Uint8Array> {
  ready ??= initWasm(wasm);
  await ready;
  const loaded = await Promise.allSettled(FONT_FILES.map((path) => readFile(path)));
  const fontBuffers = loaded.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (fontBuffers.length === 0)
    throw new Error("Preview requires Arial or DejaVu Sans system fonts");
  const palette: Readonly<Record<string, string>> = FALLBACK[theme];
  const resolved = svg.replace(
    /var\((--[^,]+),\s*([^)]+)\)/g,
    (_match, token: string, fallback: string) => palette[token] ?? fallback,
  );
  const renderer = new Resvg(resolveColorMixes(resolved), {
    background: palette["--scene-surface"] ?? "white",
    font: {
      fontBuffers,
      defaultFontFamily: "Arial",
      sansSerifFamily: "Arial",
      monospaceFamily: "Courier New",
    },
  });
  try {
    const rendered = renderer.render();
    try {
      return rendered.asPng();
    } finally {
      rendered.free();
    }
  } finally {
    renderer.free();
  }
}
