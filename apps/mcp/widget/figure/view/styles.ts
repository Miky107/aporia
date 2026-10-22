// CSS of the figure widget on the `--scene-*` tokens, after docs/mockups/escenas-v2/shell.css: one calm column inline,
// a scene column plus the study rail in fullscreen (a bottom sheet under 760 px), and a compact strip in
// picture-in-picture. Spacing steps are 4/8/12/16/24/32; coral (tension) never marks an error.

export const FIGURE_CSS = `
:root { --rail: 264px; --gap: 12px; }
.fig-app { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; min-height: 100%; }
.fig-main { display: flex; flex-direction: column; gap: var(--gap); padding: 12px; min-width: 0; }
.fig-main > [hidden] { display: none !important; }

.fig-head { display: flex; flex-direction: column; gap: 4px; }
.fig-eyebrow { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px; color: var(--scene-text-muted); }
.fig-label { font-family: var(--scene-font-mono); }
.fig-state::before { content: ""; display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px;
  vertical-align: 1px; border: 1.5px solid var(--scene-muted); }
.fig-state[data-phase="predicted"]::before { background: linear-gradient(90deg, var(--scene-ink) 50%, transparent 50%); border-color: var(--scene-ink); }
.fig-state[data-phase="exploring"]::before { background: var(--scene-accent); border-color: var(--scene-accent); }
.fig-title { font-size: 18px; line-height: 1.3; font-weight: 600; }
.q { border-left: 3px solid var(--scene-accent); padding: 4px 0 4px 12px; margin-top: 4px; }
.q-text { font-size: 16px; font-weight: 600; }
.q.done { border-left-color: var(--scene-line); }
.q.done .q-text { font-weight: 500; color: var(--scene-text-muted); }

.stage { position: relative; }
.stage-box { position: relative; width: 100%; height: 340px; overflow: hidden; background: var(--scene-surface-2);
  border: 1px solid var(--scene-line); border-radius: var(--scene-radius); }
.svg-host, .externals, .overlay { position: absolute; inset: 0; }
.svg-host > svg { display: block; width: 100%; height: 100%; }
.stage-box.skeleton .svg-host, .stage-box.skeleton .externals { visibility: hidden; }
.externals { pointer-events: none; }
.external { position: absolute; pointer-events: auto; overflow: hidden; border-radius: 8px; }
.external-fallback { padding: 12px; font-size: 13.5px; color: var(--scene-text-muted); overflow: auto; height: 100%; }
/* The frame keeps the root's scheme and its document accepts both (srcdoc.ts): unequal schemes paint it opaque. */
.sandbox-frame { display: block; width: 100%; border: 0; background: transparent; }
.fallback-table { border-collapse: collapse; font-size: 13px; margin-top: 8px; width: 100%; }
.fallback-table th, .fallback-table td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--scene-line); }
.overlay { pointer-events: none; }
.overlay.drawing { pointer-events: auto; cursor: crosshair; touch-action: none; }
.overlay svg { width: 100%; height: 100%; display: block; }
.overlay path { fill: none; stroke: var(--scene-ink); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.overlay circle { fill: var(--scene-accent); }
[data-tappable] { cursor: pointer; }
[data-tappable]:focus-visible { outline: 2px solid var(--scene-accent); outline-offset: 2px; }
.is-selected { filter: drop-shadow(0 0 2px var(--scene-accent)) drop-shadow(0 0 1px var(--scene-accent)); }
.is-added { animation: flash 2.4s ease-out 1; }
@keyframes flash { 0%, 40% { filter: drop-shadow(0 0 5px var(--scene-accent)); } 100% { filter: none; } }

.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chips:empty, .predict-slot:empty, .controls-slot:empty { display: none; }
.chip { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 4px 6px; padding: 4px 10px; font-size: 13px;
  border: 1px solid var(--scene-line); border-radius: 999px; background: var(--scene-surface); }
.chip-label { color: var(--scene-text-muted); }
.chip-value { font-family: var(--scene-font-mono); font-weight: 600; font-variant-numeric: tabular-nums; }
.chip.lit { border-color: var(--scene-accent); background: var(--scene-accent-soft); }
.chip .seal { font-size: 11.5px; }

.notices { display: flex; flex-direction: column; gap: 8px; }
.notice.added { border-left: 3px solid var(--scene-accent); }

.predict, .controls-wrap, .ask { border-top: 1px dashed var(--scene-line); padding-top: 12px; display: flex;
  flex-direction: column; gap: 8px; }
.predict-hint, .ctl-hint { font-size: 13px; }
.predict-value { display: flex; align-items: center; gap: 8px; }
.predict-value input[type="range"], .ctl-slider input[type="range"] { flex: 1; min-width: 0; height: 44px;
  accent-color: var(--scene-accent); }
.ctl-value { font-family: var(--scene-font-mono); font-size: 13.5px; min-width: 64px; text-align: right;
  font-variant-numeric: tabular-nums; }
.seg { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.seg-btn { border-radius: 10px; }
.seg-btn[aria-pressed="true"] { text-decoration: underline; text-decoration-color: var(--scene-accent);
  text-decoration-thickness: 2px; text-underline-offset: 4px; }
.predict-order { display: flex; flex-direction: column; gap: 4px; counter-reset: order; }
.predict-order li { display: flex; align-items: center; gap: 4px; padding: 0 4px 0 12px; border: 1px solid var(--scene-line);
  border-radius: 10px; background: var(--scene-surface); counter-increment: order; }
.predict-order li::before { content: counter(order); font-family: var(--scene-font-mono); font-size: 12px;
  color: var(--scene-text-muted); min-width: 16px; }
.order-label { flex: 1; min-width: 0; font-size: 14px; }
.predict-spans { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.predict-span { flex: 1; font-size: 13.5px; }
.predict-choice .btn, .predict-spans .btn { border-radius: 10px; }
.predict-draft, .prediction-mark { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: 14px; }
.draft-label, .mark-label { font-weight: 600; }
.prediction-mark { padding: 8px 12px; border-radius: 10px; background: var(--scene-surface-2); }
.mark-title { font-size: 12.5px; color: var(--scene-text-muted); }

.controls { display: flex; flex-direction: column; gap: 4px; }
.controls:disabled { opacity: .55; }
.ctl-row { display: flex; align-items: center; gap: 8px; }
.ctl { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.ctl-label { font-size: 13.5px; color: var(--scene-text-muted); min-width: 0; flex: 0 1 auto; }
.ctl-slider .ctl-label { flex: 0 0 auto; max-width: 40%; }
.ctl-stepper .ctl-label { flex: 1; }
.ctl-toggle { justify-content: space-between; border-radius: 10px; }
.ctl-toggle[aria-checked="true"] { border-color: var(--scene-accent); background: var(--scene-accent-soft); }

.tour { display: flex; flex-direction: column; gap: 8px; border-top: 1px dashed var(--scene-line); padding-top: 12px; }
.tour-title { font-size: 12.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--scene-text-muted); }
.tour-cards { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x proximity; padding-bottom: 4px; }
.tour-cards li { scroll-snap-align: start; flex: 0 0 auto; }
.tour-card { border-radius: 10px; font-weight: 500; font-size: 13.5px; }
.tour-card[aria-current="step"] { border-color: var(--scene-accent); background: var(--scene-accent-soft); font-weight: 600; }
.tour-caption { font-size: 14px; min-height: 1.5em; }
.tour-nav { display: flex; gap: 4px; align-items: center; }
.tour-nav .btn { font-size: 18px; }
.tour-nav .tour-play { font-size: 14px; }
.tour.locked .tour-cards, .tour.locked .tour-list { opacity: .55; }
.tour-list { display: flex; flex-direction: column; gap: 8px; }
.tour-step { display: flex; flex-direction: column; gap: 4px; }
.tour-step .tour-card { justify-content: flex-start; text-align: left; }
.tour-step-caption { font-size: 13px; padding-left: 16px; }

.ask { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; }
.ask-target { font-size: 14px; font-weight: 600; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.actions .commit { min-width: 120px; }
.actions .commit[aria-busy="true"] { opacity: .7; }
.fig-error { padding: 24px 16px; text-align: center; color: var(--scene-text-muted); }

.rail-toggle { display: none; }
.study { display: none; }
:root[data-display="fullscreen"] .fig-app { grid-template-columns: var(--rail) minmax(0, 1fr); height: 100vh; }
:root[data-display="fullscreen"] .study { display: flex; }
:root[data-display="fullscreen"] .fig-main { overflow: auto; padding: 0 24px 32px; max-width: 920px; width: 100%;
  justify-self: center; }
:root[data-display="fullscreen"] .actions { position: sticky; top: 0; z-index: 3; order: -1; margin: 0 -24px;
  padding: 8px 24px; background: var(--scene-surface); border-bottom: 1px solid var(--scene-line); }
:root[data-display="pip"] .fig-main { padding: 8px; gap: 8px; }
:root[data-display="pip"] .fig-head .q, :root[data-display="pip"] .tour, :root[data-display="pip"] .ask,
:root[data-display="pip"] .notices { display: none; }

@media (max-width: 760px) {
  :root[data-display="fullscreen"] .fig-app { grid-template-columns: minmax(0, 1fr); }
  :root[data-display="fullscreen"] .fig-main { padding: 0 16px 96px; }
  :root[data-display="fullscreen"] .actions { margin: 0 -16px; padding: 8px 16px; }
  :root[data-display="fullscreen"] .rail-toggle { display: inline-flex; }
  :root[data-display="fullscreen"] .study { position: fixed; left: 0; right: 0; bottom: 0; z-index: 5; max-height: 76vh;
    border-radius: 18px 18px 0 0; border-right: 0; border-top: 1px solid var(--scene-line); transform: translateY(105%);
    transition: transform .25s ease; box-shadow: 0 -8px 24px var(--scene-shadow); }
  :root[data-display="fullscreen"] .study.open { transform: none; }
  .scrim { position: fixed; inset: 0; z-index: 4; background: rgba(0, 0, 0, .25); }
}
@media (min-width: 761px) { .scrim { display: none; } :root[data-display="fullscreen"] .fig-main > .tour { display: none; } }
@media (max-width: 420px) {
  .fig-main { padding: 8px; }
  .actions .btn { flex: 1 1 auto; }
  .ctl-slider { flex-wrap: wrap; }
  .ctl-slider .ctl-label { max-width: none; flex: 1 0 60%; }
  .ctl-slider input[type="range"] { order: 3; flex: 1 0 100%; }
}
`;
