/**
 * Static gate for slow-layer code (ADR-029) before it is stored or shown. The sandbox frame already has no network and
 * an opaque origin; this rejects code that tries to leave it anyway, so a refused draft never reaches the learner.
 */

export const SLOW_CODE_MAX = 8000;

export type SlowCodeInspection =
  { readonly ok: true } | { readonly ok: false; readonly errors: string[] };

/** Each forbidden capability, as a pattern and the name the error reports. */
const FORBIDDEN: readonly (readonly [RegExp, string])[] = [
  [/\bfetch\b/, "fetch"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bEventSource\b/, "EventSource"],
  [/\beval\s*\(/, "eval("],
  [/\bnew\s+Function\b/, "new Function"],
  [/\bFunction\s*\(/, "Function("],
  [/\bimport\s*\(/, "import("],
  [/\bimportScripts\b/, "importScripts"],
  [/\bdocument\s*\.\s*cookie\b/, "document.cookie"],
  [/\blocalStorage\b/, "localStorage"],
  [/\bsessionStorage\b/, "sessionStorage"],
  [/\bindexedDB\b/, "indexedDB"],
  [/\bwindow\s*\.\s*open\b/, "window.open"],
  [/(?<![\w$.])parent\s*\./, "parent."],
  [/(?<![\w$.])top\s*\./, "top."],
  [/\bopener\b/, "opener"],
  [/\bpostMessage\b/, "postMessage"],
  [/<\s*script/i, "<script"],
  [/\bnavigator\s*\.\s*sendBeacon\b/, "navigator.sendBeacon"],
];

/** O(code) Errors for oversize code, a missing registration, and each forbidden capability it names. Never throws. */
export function inspectSlowCode(code: string): SlowCodeInspection {
  const errors: string[] = [];
  if (code.length > SLOW_CODE_MAX)
    errors.push(`code is longer than ${String(SLOW_CODE_MAX)} characters`);
  if (!/\baporia\s*\.\s*register\s*\(/.test(code)) errors.push("code never calls aporia.register(");
  for (const [pattern, name] of FORBIDDEN) if (pattern.test(code)) errors.push(`code uses ${name}`);
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
