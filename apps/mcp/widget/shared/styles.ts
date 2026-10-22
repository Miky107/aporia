// Base CSS of both widgets, on the `--scene-*` tokens (theme.ts): host typography and surfaces, 44 pt targets, a
// visible focus ring, provenance seals, notices, and calm motion that stops entirely under reduced motion.

export const BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { margin: 0; padding: 0; background: transparent; }
/* The host sizes the frame to the content (auto height). A scrollbar would narrow the page, re-flow the
   aspect-sized figure and change the height again: a resize loop. Hosts forbid nested scroll anyway. */
html { overflow: hidden; }
body {
  font: 15px/1.5 var(--scene-font); color: var(--scene-ink); -webkit-font-smoothing: antialiased;
  padding: var(--inset-top, 0) var(--inset-right, 0) var(--inset-bottom, 0) var(--inset-left, 0);
}
h1, h2, h3, p, ol, ul, figure, fieldset { margin: 0; }
ol, ul { padding: 0; list-style: none; }
fieldset { border: 0; padding: 0; min-width: 0; }
button, input, select { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--scene-accent); outline-offset: 2px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.btn {
  min-height: 44px; min-width: 44px; padding: 0 16px; display: inline-flex; align-items: center; justify-content: center;
  gap: 6px; border-radius: 999px; border: 1px solid var(--scene-line); background: var(--scene-surface);
  font-size: 14px; font-weight: 600; cursor: pointer; transition: background .2s, border-color .2s, color .2s;
}
.btn:hover:not(:disabled) { border-color: var(--scene-muted); }
.btn:disabled { opacity: .45; cursor: default; }
.btn.primary { background: var(--scene-accent); border-color: var(--scene-accent); color: var(--scene-surface); }
.btn.quiet { border-color: transparent; background: transparent; color: var(--scene-text-muted); }
.btn[aria-pressed="true"], .btn[aria-current="true"], .btn[aria-selected="true"] {
  border-color: var(--scene-accent); background: var(--scene-accent-soft); color: var(--scene-ink);
}
.seal {
  display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 500;
  color: var(--scene-text-muted); white-space: nowrap;
}
.seal-glyph { font-size: 11px; line-height: 1; color: var(--scene-muted); }
.notice {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 8px 12px; border-radius: 10px;
  background: var(--scene-surface-2); border: 1px solid var(--scene-line); font-size: 13.5px; color: var(--scene-text-muted);
}
.muted { color: var(--scene-text-muted); }
.skeleton { background: linear-gradient(90deg, var(--scene-surface-2), var(--scene-line), var(--scene-surface-2));
  background-size: 200% 100%; animation: shimmer 1.4s ease-in-out infinite; border-radius: 10px; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@keyframes added { from { background: var(--scene-accent-soft); outline-color: var(--scene-accent); } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}
:root[data-motion="reduced"] *, :root[data-motion="reduced"] *::before { animation: none !important; transition: none !important; }
`;

/** Installs `css` once under `id`. O(1). */
export function installCss(doc: Document, id: string, css: string): void {
  if (doc.getElementById(id)) return;
  const style = doc.createElement("style");
  style.id = id;
  style.textContent = css;
  doc.head.append(style);
}
