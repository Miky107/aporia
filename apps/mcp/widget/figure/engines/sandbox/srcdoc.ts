// The document a sandboxed figure program runs in: no network, no storage, only inline scripts and the shell's own
// library chunks. The program's `export default` becomes a global the in-sandbox runtime calls with `ctx`.

/** A script given either by URL (lean build, from assetsBase) or inline (inline build). */
export type ScriptSource = { readonly src: string } | { readonly text: string };

export interface SrcdocInput {
  readonly code: string;
  readonly runtime: ScriptSource;
  readonly libs: readonly ScriptSource[];
  /** Origin scripts may load from (assetsBase origin); absent when everything is inline. */
  readonly scriptOrigin?: string;
}

/** Global the program's default export is assigned to. */
export const SETUP_GLOBAL = "__aporiaSetup";

/** `</script` would close an inline script early and `<!--` can make the parser skip the real end tag; `\x3C` reads as
 * `<` in the string, template and regex literals those sequences sit in. O(text). */
const escapeScript = (text: string): string => text.replace(/<(?=!--|\/script)/gi, "\\x3C");
const escapeAttr = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Rewrites the first `export default` into an assignment, so the program runs as a classic inline script. */
export function programScript(code: string): string {
  const body = code.replace(/export\s+default\s+/, `globalThis.${SETUP_GLOBAL} = `);
  return `try {\n${body}\n} catch (e) { globalThis.__aporiaLoadError = String(e && e.message || e); }`;
}

export function scriptTag(s: ScriptSource): string {
  return "src" in s
    ? `<script src="${escapeAttr(s.src)}"></script>`
    : `<script>${escapeScript(s.text)}</script>`;
}

/** Content-Security-Policy of the sandbox document. */
export function sandboxCsp(scriptOrigin: string | undefined): string {
  const scripts = ["'unsafe-inline'", scriptOrigin].filter(Boolean).join(" ");
  return `default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'`;
}

const STYLE =
  "html,body{margin:0;height:100%;overflow:hidden;background:transparent;font:14px/1.4 system-ui,sans-serif}#root{position:absolute;inset:0}[hidden]{display:none!important}";

export function buildSrcdoc(input: SrcdocInput): string {
  return [
    // One fixed scheme, the same one the frame element declares (styles.ts): a browser paints a frame opaque when its
    // document's scheme differs from its element's, so both say light and the frame stays transparent in either theme.
    // The program paints with the theme tokens it is given, never with the scheme's defaults.
    '<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(sandboxCsp(input.scriptOrigin))}">`,
    `<style>${STYLE}</style></head><body><div id="root"></div>`,
    ...input.libs.map(scriptTag),
    `<script>${escapeScript(programScript(input.code))}</script>`,
    scriptTag(input.runtime),
    "</body></html>",
  ].join("");
}
