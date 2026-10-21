import { SANDBOX_SDK } from "./sandboxSdk";

/**
 * The slow layer's sandbox document. The frame is `sandbox="allow-scripts"` without `allow-same-origin`, so it runs
 * on an opaque origin with no cookies, storage or access to the app; the CSP below forbids every fetch, socket,
 * form, frame and remote load, and `eval` (the code arrives as one inline script, never as a string to evaluate).
 */
export const SANDBOX_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "connect-src 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

/**
 * The bootstrap: it exposes `aporia.register({ load, update })` to the generated code and speaks JSON-RPC with the
 * parent. `load` hands the code a root element, the JSON model, the theme and the drawing helpers (`sdk`); a throw or a missing registration is an error
 * reply, so the host keeps the fast scene.
 */
const BOOTSTRAP = `(() => {
  ${SANDBOX_SDK}
  const send = (m) => parent.postMessage(Object.assign({ jsonrpc: "2.0" }, m), "*");
  let figure = null;
  /** The figure's answer carries what it painted, so the host can tell whether it is richer than the fast scene. A figure that draws in a later frame gets until then, but never more than 300 ms. */
  const report = (id, root, tally) => {
    const now = drawn(root, tally);
    if (now.shapes + now.texts > 0) return send({ id, result: { ok: true, drawn: now } });
    let sent = false;
    const once = () => { if (!sent) { sent = true; send({ id, result: { ok: true, drawn: drawn(root, tally) } }); } };
    requestAnimationFrame(() => requestAnimationFrame(once));
    setTimeout(once, 300);
  };
  window.aporia = Object.freeze({ register: (f) => { if (!figure && f && typeof f.load === "function") figure = f; } });
  window.addEventListener("error", (e) => send({ id: null, error: { code: -32000, message: String(e.message) } }));
  window.addEventListener("message", (e) => {
    if (e.source !== parent) return;
    const m = e.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (m.method === "load") {
      try {
        if (!figure) throw new Error("the code registered no figure");
        const root = document.getElementById("root");
        root.style.width = m.params.width + "px";
        root.style.height = m.params.height + "px";
        const p = m.params;
        const theme = Object.freeze(Object.assign({}, p.theme));
        const tally = newTally();
        figure.load(Object.freeze({ root, model: p.model, params: p.params, reducedMotion: p.reducedMotion, width: p.width, height: p.height, theme, sdk: makeSdk(theme, p.reducedMotion, tally) }));
        report(m.id, root, tally);
      } catch (err) {
        send({ id: m.id, error: { code: -32000, message: String(err && err.message || err) } });
      }
    } else if (m.method === "update" && figure && typeof figure.update === "function") {
      try { figure.update(m.params.params); } catch (err) { send({ id: null, error: { code: -32000, message: String(err && err.message || err) } }); }
    }
  });
})();`;

/** O(code) Keeps the code inside its script element: no `</script` or `<!--` can close or comment it out. */
const inert = (code: string): string =>
  code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

/** O(code) The whole sandbox document: CSP, a root element, the bootstrap, the generated code, then `ready`. */
export function sandboxDocument(code: string): string {
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`,
    "<style>html,body{margin:0;background:transparent;overflow:hidden}#root{position:relative}</style>",
    '</head><body><div id="root"></div>',
    `<script>${BOOTSTRAP}</script>`,
    `<script>${inert(code)}</script>`,
    '<script>parent.postMessage({ jsonrpc: "2.0", method: "ready" }, "*");</script>',
    "</body></html>",
  ].join("");
}
