/**
 * The drawing helpers the sandboxed code gets as `ctx.sdk` (the surface slow.generate_code describes). It runs inside
 * the opaque-origin frame as plain script, so it only touches the frame's own document; colours come from the theme
 * the host passes in `load`, never from the app's styles.
 */

/** The colour names the prompt allows; the host fills each from the app's tokens. */
export const THEME_NAMES = ["ink", "muted", "accent", "surface", "line", "tension"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];
export type SandboxTheme = Readonly<Record<ThemeName, string>>;

/**
 * O(1) Defines `makeSdk(theme, reducedMotion, tally)` in the frame, which the bootstrap calls once per `load`, and
 * `newTally` and `drawn`, with which the bootstrap reports how much the code painted (the twin of drawnIn in
 * swap.ts, so the host can compare it with the fast scene). A canvas has no elements to count, so its context is
 * wrapped to tally fills, strokes and named texts; the tally keeps the busiest stretch between two clears, which is
 * one frame of a figure that redraws.
 */
export const SANDBOX_SDK = `const newTally = () => ({ shapes: 0, texts: 0, peakShapes: 0, peakTexts: 0 });
const NAMED = /\\p{L}/u;
const KIND = { fill: "shapes", stroke: "shapes", fillRect: "shapes", strokeRect: "shapes", drawImage: "shapes", fillText: "texts", strokeText: "texts" };
const counted = (g, tally) => new Proxy(g, {
  get(target, key) {
    const value = target[key];
    if (typeof value !== "function") return value;
    return (...args) => {
      if (key === "clearRect") {
        tally.peakShapes = Math.max(tally.peakShapes, tally.shapes); tally.peakTexts = Math.max(tally.peakTexts, tally.texts);
        tally.shapes = 0; tally.texts = 0;
      } else if (KIND[key] === "shapes" || (KIND[key] === "texts" && NAMED.test(String(args[0])))) tally[KIND[key]] += 1;
      return value.apply(target, args);
    };
  },
  set(target, key, value) { target[key] = value; return true; },
});
const drawn = (root, tally) => {
  const painted = (n) => n.closest("defs,clipPath,mask,pattern,marker") === null;
  const shapes = [...root.querySelectorAll("path,circle,ellipse,rect,line,polygon,polyline,image")].filter(painted).length;
  const texts = [...root.querySelectorAll("text")].filter((n) => painted(n) && NAMED.test(n.textContent)).length;
  return { shapes: shapes + Math.max(tally.peakShapes, tally.shapes), texts: texts + Math.max(tally.peakTexts, tally.texts) };
};
const makeSdk = (theme, reducedMotion, tally = newTally()) => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs || {})) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  };
  const svg = (root, w, h) => el("svg", { width: w, height: h, viewBox: "0 0 " + w + " " + h }, root);
  const text = (parent, x, y, str, attrs) => {
    const n = el("text", Object.assign({ x, y, fill: theme.ink, "font-size": 12, "font-family": "system-ui, sans-serif" }, attrs || {}), parent);
    n.textContent = String(str);
    return n;
  };
  const canvas = (root, w, h) => {
    const c = document.createElement("canvas");
    const r = window.devicePixelRatio || 1;
    c.width = Math.round(w * r); c.height = Math.round(h * r);
    c.style.width = w + "px"; c.style.height = h + "px";
    root.appendChild(c);
    const g = c.getContext("2d");
    g.scale(r, r);
    return counted(g, tally);
  };
  const scale = (dom, range) => (v) => range[0] + ((v - dom[0]) / ((dom[1] - dom[0]) || 1)) * (range[1] - range[0]);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const loop = (fn) => {
    if (reducedMotion) { fn(0); return () => {}; }
    let id = 0; const t0 = performance.now();
    const tick = (now) => { fn((now - t0) / 1000); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  };
  const color = (name) => theme[name] || theme.ink;
  return Object.freeze({ el, svg, text, canvas, scale, lerp, clamp, loop, color });
};`;
