/** Numeric visibility is an alpha gate during choreography, clamped like opacity. */
export function visualAlpha(props: Readonly<Record<string, unknown>> = {}): number {
  return unitAlpha(props["opacity"] ?? 1) * unitAlpha(props["visible"] ?? 1);
}
export function unitAlpha(value: unknown): number {
  return Math.max(0, Math.min(1, Number(value)));
}
