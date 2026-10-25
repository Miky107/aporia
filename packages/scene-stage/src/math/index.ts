import { renderMath } from "./engine.js";
import type { MathGraphic } from "../types.js";
import { immutable } from "@aporia/scene-runtime/motion";

const BUDGET = 16 * 1024 * 1024;
const cache = new Map<string, { graphic: MathGraphic; bytes: number }>();
let bytes = 0;
const FORBIDDEN =
  /\\(?:require|href|url|style|class|cssId|data|includegraphics|html\w*|unicode|def|gdef|newcommand)\b/;
function sourceOf(tex: string, parts: Readonly<Record<string, string>>): string {
  if (
    tex.length > 12000 ||
    FORBIDDEN.test(tex) ||
    Object.values(parts).some((p) => FORBIDDEN.test(p))
  )
    throw new Error("unsupported math source or resource macro");
  const seen = new Set<string>();
  const source = tex.replace(/\{\{([A-Za-z][\w-]*)\}\}/g, (_match: string, id: string) => {
    if (seen.has(id) || !Object.hasOwn(parts, id))
      throw new Error("ambiguous or unknown math part");
    if (!/^[A-Za-z][\w-]{0,60}$/.test(id)) throw new Error("invalid math part id");
    seen.add(id);
    return `\\cssId{aporia-part-${id}}{${parts[id] ?? ""}}`;
  });
  if (Object.keys(parts).some((id) => !seen.has(id))) throw new Error("unused math part");
  return source;
}
/** Whole-expression typesetting preserves fractions, scripts and scalable delimiters. */
export function typesetMath(
  tex: string,
  parts: Readonly<Record<string, string>> = {},
): MathGraphic {
  const source = sourceOf(tex, parts),
    old = cache.get(source);
  if (old) {
    cache.delete(source);
    cache.set(source, old);
    return old.graphic;
  }
  const rendered = renderMath(source),
    graphic = immutable({ ...rendered, parts: Object.keys(parts) });
  const size = new TextEncoder().encode(JSON.stringify(graphic)).byteLength;
  if (size > BUDGET) throw new Error("mathematical geometry exceeds cache budget");
  while (bytes + size > BUDGET) {
    const key = cache.keys().next().value;
    if (key === undefined) break;
    bytes -= cache.get(key)?.bytes ?? 0;
    cache.delete(key);
  }
  cache.set(source, { graphic, bytes: size });
  bytes += size;
  return graphic;
}
export function clearMathCache(): void {
  cache.clear();
  bytes = 0;
}
export function mathCacheUsage(): { bytes: number; entries: number; limit: number } {
  return { bytes, entries: cache.size, limit: BUDGET };
}
