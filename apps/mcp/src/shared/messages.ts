// The English catalog of every string the figure view writes itself: the caption, the Expand icon's name, control names,
// two notices and accessibility sentences (decision 002: the view only draws and never speaks in the chat). Keys are stable wire names; values are
// English templates with `{name}` placeholders. Model-authored translations arrive as project data in
// `Localization.messages` (types.ts); missing entries fall back to the English template.
// Keys carry the `widget.` namespace so the same `messages` map can also hold the scene-runtime and scene-3d catalogs
// without collisions.

export const MESSAGES = {
  "widget.figure": "Fig. {n}",
  "widget.error": "The figure could not be shown.",
  "widget.updateFailed": "The update could not be shown. The previous figure is still available.",
  "widget.expand": "Expand",
  "widget.inline": "Back to chat",
  "widget.newer": "There is a newer version (v{n}).",
  "widget.continues": "This figure continues below.",
  "widget.degraded": "Simplified view: {reason}",
  "widget.rung.primitive": "a part of the figure is drawn in a simpler form",
  "widget.rung.table": "the figure is shown as a table of its values",
  "widget.rung.text": "the figure is described in words",
  "widget.play": "Play",
  "widget.pause": "Pause",
  "widget.decrease": "Decrease",
  "widget.increase": "Increase",
  "widget.precise": "Precise values and keyboard controls",
  "widget.directHint": "Explore the figure · ⋯ for precise values",
  "widget.resetView": "Reset view",
  "widget.manipulateHint": "Explore the figure or use the controls.",
  "widget.controls": "Figure controls",
  "widget.selected": "Selected: {target}",
  "widget.3d.unavailable": "3D engine not available",
  "widget.3d.noWebgl": "WebGL not available",
  "widget.3d.failed": "The 3D engine failed",
  "widget.table.object": "object",
  "widget.table.shape": "shape",
  "widget.table.label": "label",
  "widget.sandbox.failed": "The figure's code could not run.",
  "widget.describe.question": "Open question: {question}",
  "widget.describe.figure": "The figure has no written description.",
} as const;

export type MessageKey = keyof typeof MESSAGES;
