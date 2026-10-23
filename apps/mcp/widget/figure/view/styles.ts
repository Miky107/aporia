// CSS of the figure widget on the `--scene-*` tokens (the host's own variables, theme.ts): one calm card holding the
// drawing, its caption right under it, at most a short notice and one compact row per control. Fullscreen is the same
// card, larger; picture-in-picture is the drawing alone. Spacing steps are 4/8/12/16/24; coral (tension) never marks an
// error, nothing glows, and nothing scrolls inside the frame.

const CARD = `
:root { --gap: 8px; }
.fig-app { display: grid; grid-template-columns: minmax(0, 1fr); }
.fig-main { display: flex; flex-direction: column; min-width: 0; padding: 12px; background: var(--scene-surface);
  border: var(--scene-border-width) solid var(--scene-line); border-radius: var(--scene-radius); }
.fig-main > [hidden] { display: none !important; }

.stage { position: relative; display: flex; flex-direction: column; gap: 6px; }
.stage-box { position: relative; width: 100%; height: 340px; overflow: hidden; background: transparent;
  border-radius: var(--scene-radius-sm); }
.svg-host, .externals { position: absolute; inset: 0; }
.svg-host > svg { display: block; width: 100%; height: 100%; }
.svg-host text[font-family^="JetBrains"] { font-family: var(--scene-font-mono); font-variant-ligatures: none; }
.stage-box.skeleton .svg-host, .stage-box.skeleton .externals { visibility: hidden; }
.externals { pointer-events: none; }
.external { position: absolute; pointer-events: auto; overflow: hidden; border-radius: var(--scene-radius-sm); }
.external-fallback { padding: 12px; font-size: 13.5px; color: var(--scene-text-muted); overflow: auto; height: 100%; }
/* The frame and its document both declare light (srcdoc.ts): unequal schemes would paint it opaque in a dark theme. */
.sandbox-frame { display: block; width: 100%; border: 0; background: transparent; color-scheme: light; }
.fallback-table { border-collapse: collapse; font-size: 13px; margin-top: 8px; width: 100%; }
.fallback-table th, .fallback-table td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--scene-line); }

.fig-foot { display: flex; align-items: baseline; gap: 8px; min-height: 18px; padding: 2px 2px 0; }
.fig-caption { font-size: 12.5px; line-height: 1.4; color: var(--scene-text-muted); min-width: 0; }
.notices { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.notices .notice { padding: 4px 10px; font-size: 12.5px; }
.fig-error { padding: 24px 16px; text-align: center; color: var(--scene-text-muted); }
`;

/** Pieces the person can touch: a pointer, a ring for the keyboard, and an accent outline (never a glow) when picked. */
const PIECES = `
[data-tappable], [data-draggable] { cursor: pointer; }
[data-draggable] { cursor: grab; touch-action: none; }
[data-draggable] circle { stroke: transparent; stroke-width: 18px; }
[data-draggable]:hover circle, [data-draggable]:focus-visible circle { fill: var(--scene-accent); }
[data-tappable]:focus-visible, [data-draggable]:focus-visible { outline: 2px solid var(--scene-accent); outline-offset: 2px; }
:is(rect, circle, ellipse, polygon, path, line, polyline).is-selected,
.is-selected > :is(rect, circle, ellipse, polygon, path, line, polyline) { stroke: var(--scene-accent) !important; }
rect.is-selected, .is-selected > rect { stroke-width: 2px; }
text.is-selected { fill: var(--scene-accent) !important; text-decoration: underline; }
[data-callout].is-selected > circle { fill: var(--scene-accent) !important; }
.is-near > rect { stroke: var(--scene-accent) !important; }
[data-tappable]:hover > rect:not([data-hit]) { stroke: var(--scene-accent); }
[data-key^="row:"]:hover > [data-hit], [data-key^="row:"]:focus-visible > [data-hit] { fill-opacity: .1; }
.is-quiet { opacity: .55; }
.is-added { animation: arrive 1.2s ease-out 1; }
@keyframes arrive { from { opacity: .25; } to { opacity: 1; } }
.fig-tip { position: absolute; z-index: 2; pointer-events: none; max-width: min(260px, 70%); padding: 4px 8px;
  font-size: 12px; line-height: 1.35; color: var(--scene-surface); background: var(--scene-ink);
  border-radius: var(--scene-radius-sm); box-shadow: var(--scene-shadow-sm); transform: translate(-50%, calc(-100% - 8px)); }
.fig-tip[hidden] { display: none; }
`;

/** One compact, aligned row per control, under a hairline: label, the control, its value, play. */
const CONTROLS = `
.controls-slot { margin-top: 10px; padding-top: 6px; border-top: var(--scene-border-width) solid var(--scene-line); }
.controls-slot:empty { display: none; }
.controls-wrap, .controls { display: flex; flex-direction: column; gap: 0; }
.ctl-row[hidden] { display:none; }
.ctl-row { display: flex; align-items: center; gap: 12px; min-height: 44px; }
.ctl { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ctl-slider { flex: 1; }
.ctl-label { font-size: 13px; font-weight: 600; color: var(--scene-text-muted); min-width: 0; flex: 0 1 auto;
  overflow-wrap: anywhere; }
.ctl-slider .ctl-label { max-width: 40%; }
.ctl-value { font-family: var(--scene-font-mono); font-size: 13px; color: var(--scene-ink); min-width: 48px; text-align: right;
  font-variant-numeric: tabular-nums; }
.ctl-slider input[type="range"] { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: 44px; margin: 0;
  background: transparent; cursor: pointer; }
.ctl-slider input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
  background: linear-gradient(to right, var(--scene-accent) var(--fill, 0%), var(--scene-line) var(--fill, 0%)); }
.ctl-slider input[type="range"]::-moz-range-track { height: 4px; border-radius: 2px; background: var(--scene-line); }
.ctl-slider input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; margin-top: -6px;
  border-radius: 50%; background: var(--scene-accent); border: 2px solid var(--scene-surface); box-shadow: 0 0 0 1px var(--scene-accent); }
.ctl-slider input[type="range"]::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: var(--scene-accent);
  border: 2px solid var(--scene-surface); }
.ctl-slider input[type="range"]::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--scene-accent); }
.seg { display: inline-flex; align-items: stretch; border: var(--scene-border-width) solid var(--scene-line);
  border-radius: var(--scene-radius-sm); background: var(--scene-surface); }
.btn.seg-btn, .btn.icon-btn { position: relative; min-width: 34px; min-height: 34px; padding: 0; border-radius: 0; border: 0;
  background: transparent; color: var(--scene-ink); font-size: 18px; font-weight: 500; line-height: 1; }
.btn.seg-btn::after, .btn.icon-btn::after { content: ""; position: absolute; inset: -5px; }
.btn.seg-btn:hover:not(:disabled), .btn.icon-btn:hover { background: var(--scene-surface-2); }
.seg .seg-value { display: inline-flex; align-items: center; justify-content: center; min-width: 64px; padding: 0 8px;
  border-left: var(--scene-border-width) solid var(--scene-line); border-right: var(--scene-border-width) solid var(--scene-line); }
.btn.icon-btn { border: var(--scene-border-width) solid var(--scene-line); border-radius: var(--scene-radius-sm); font-size: 11px;
  color: var(--scene-text-muted); }
.btn.icon-btn[aria-pressed="true"] { color: var(--scene-accent); border-color: var(--scene-accent); background: transparent; }
.ctl-toggle { justify-content: space-between; border-radius: var(--scene-radius-sm); }
.ctl-toggle[aria-checked="true"] { border-color: var(--scene-accent); background: var(--scene-accent-soft); }
`;

const MODES = `
:root[data-display="fullscreen"] .fig-main { margin: 16px auto; max-width: 1080px; width: calc(100% - 32px); padding: 16px 20px; }
:root[data-display="pip"] .fig-main { padding: 0; border: 0; }
:root[data-display="pip"] .notices, :root[data-display="pip"] .controls-slot, :root[data-display="pip"] .fig-foot { display: none; }

@media (max-width: 420px) {
  .fig-main { padding: 8px; }
  :root[data-display="fullscreen"] .fig-main { padding: 8px; width: calc(100% - 16px); margin: 8px auto; }
  .ctl-slider { flex-wrap: wrap; gap: 0 12px; }
  .ctl-slider .ctl-label { max-width: none; flex: 1 0 60%; }
  .ctl-slider input[type="range"] { order: 3; flex: 1 0 100%; }
}
`;

const DIRECT = `
.controls-slot { position:relative;margin:0;padding:0;border:0; }
.controls-wrap { display:flex;flex-direction:column;align-items:stretch;gap:8px;padding:8px 2px; }
.controls-wrap[hidden] { display:none; }
.controls-wrap > .controls { flex:0 1 auto;width:100%; }
.ctl-select select { min-height:40px;padding:6px 10px;border:1px solid var(--scene-line);border-radius:6px;background:var(--scene-surface);color:var(--scene-ink);font:inherit; }
.direct-control { display:flex;flex-direction:column;gap:4px;align-items:stretch; }
.process-heading { display:flex;justify-content:space-between;align-items:center; }
.process-actions { display:flex;gap:4px;align-items:center;flex-wrap:wrap; }
.stage-dot { min-width:28px;min-height:44px;padding:0;border:0;background:transparent;color:var(--scene-muted);font-size:10px;cursor:pointer; }
.stage-dot[aria-pressed="true"] { color:var(--scene-accent); }
.precision-menu { flex:0 1 auto;position:relative; }
.precision-menu summary { cursor:pointer;font-size:12px;color:var(--scene-text-muted);padding:8px; }
.precision-menu .controls { position:static;padding:8px 12px;background:var(--scene-surface);border:1px solid var(--scene-line);border-radius:8px; }
.precision-menu input[type=number] { width:90px;padding:6px;background:var(--scene-surface);color:var(--scene-ink);border:1px solid var(--scene-line);border-radius:6px; }
.interaction-hint { flex:0 1 auto;font-size:11px;color:var(--scene-text-muted);min-height:16px; }
.scene-reset { position:absolute;top:8px;right:8px;z-index:2;width:36px;height:36px;padding:9px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:var(--scene-ink);opacity:.55;cursor:pointer; }
.scene-reset[hidden] { display:none; }
.scene-reset:hover,.scene-reset:focus-visible { opacity:1;background:var(--scene-surface); }
.scene-reset:focus-visible { outline:2px solid var(--scene-accent);outline-offset:2px; }
.scene-reset svg { width:18px;height:18px; }
`;
export const FIGURE_CSS = [CARD, PIECES, CONTROLS, MODES, DIRECT].join("");
