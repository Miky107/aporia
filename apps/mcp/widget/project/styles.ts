// Project widget CSS on the `--scene-*` tokens: a compact inline summary, and in fullscreen a top bar, the view tabs and
// one panel (two columns on the map from 761 px). Spacing steps are 4/8/12/16/24/32.

export const PROJECT_CSS = `
.proj { display: block; }
.proj-inline { display: flex; flex-direction: column; gap: 16px; padding: 16px; }
.proj-head { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.proj-mode { font-size: 12.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--scene-text-muted); }
.proj-title { font-size: 18px; font-weight: 650; line-height: 1.3; }
.proj-goal { font-size: 14px; color: var(--scene-text-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; }
.proj-section { display: flex; flex-direction: column; gap: 8px; }
.proj-h { font-size: 12.5px; font-weight: 600; color: var(--scene-text-muted); }
.proj-review { font-size: 14px; padding: 8px 12px; border-radius: 10px; background: var(--scene-surface-2); }
.proj .actions { display: flex; justify-content: flex-end; padding: 0 16px 16px; }
.proj-error { padding: 24px 16px; text-align: center; color: var(--scene-text-muted); }
.proj-skeleton { height: 220px; margin: 16px; }
.nodes { display: flex; flex-direction: column; gap: 8px; }
.node { display: flex; flex-direction: column; gap: 4px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--scene-line);
  background: var(--scene-surface); }
.node-text { margin: 0; font-size: 14.5px; line-height: 1.45; }
.node-quote { padding-left: 12px; border-left: 2px solid var(--scene-accent); }
.node-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.node-status { font-size: 12.5px; font-weight: 600; color: var(--scene-text-muted); }
.node[data-status="open"] .node-status { color: var(--scene-accent); }
.node-fig { min-height: 36px; padding: 0 8px; font-size: 13px; }
.proj-groups { display: flex; flex-direction: column; gap: 24px; }
.proj-figures { display: flex; flex-direction: column; gap: 4px; }
.proj-link { width: 100%; justify-content: space-between; border-radius: 10px; font-weight: 500; text-align: left; }
.coverage { display: flex; flex-direction: column; gap: 8px; }
.cov-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding: 8px 12px;
  border-bottom: 1px solid var(--scene-line); }
.cov-section { font-weight: 600; }
.cov-marks { display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 13px; }
.cov-marks li[data-mark] { color: var(--scene-accent); font-weight: 600; }
.cov-marks li + li::before { content: "·"; margin-right: 8px; color: var(--scene-muted); font-weight: 400; }

.proj-full { display: flex; flex-direction: column; min-height: 100vh; }
.proj-bar { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 24px 8px; }
.proj-bar > .btn { flex: none; white-space: nowrap; }
.tabs { position: sticky; top: 0; z-index: 2; display: flex; gap: 4px; overflow-x: auto; padding: 8px 24px;
  background: var(--scene-surface); border-bottom: 1px solid var(--scene-line); scrollbar-width: none; }
.tab { flex: none; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: none; font-weight: 600;
  font-size: 14px; color: var(--scene-text-muted); cursor: pointer; }
.tab:hover { color: var(--scene-ink); }
.tab[aria-selected="true"] { background: var(--scene-accent-soft); color: var(--scene-ink); }
.proj-panel { padding: 24px; max-width: 960px; width: 100%; margin: 0 auto; }
.proj-panel:focus-visible { outline-offset: -2px; }
.proj-map { display: grid; gap: 24px; }
.proj-side { display: flex; flex-direction: column; gap: 16px; }
@media (min-width: 761px) { .proj-map { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); align-items: start; } }
@media (max-width: 760px) {
  .proj-bar { padding: 12px 16px 4px; }
  .tabs { padding: 8px 16px; }
  .proj-panel { padding: 16px; }
}
`;
