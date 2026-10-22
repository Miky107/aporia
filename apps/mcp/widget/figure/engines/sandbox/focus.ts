/** A redraw may replace the focused SVG/HTML control; keep keyboard exploration on its stable id. */
export function preserveFocus(doc: Document, draw: () => void): void {
  const before = doc.activeElement;
  const id = before?.id;
  draw();
  if (!id || before.isConnected || doc.activeElement !== doc.body) return;
  doc.getElementById(id)?.focus({ preventScroll: true });
}
