import type { Box } from "../layout/types.js";

/** Primitive types the SVG runtime does not draw: the host mounts their engines over the reserved box. */
export const EXTERNAL_TYPES = ["space3d", "sandbox", "stage"] as const;
export type ExternalType = (typeof EXTERNAL_TYPES)[number];

/**
 * A region of the figure owned by another engine (3D or sandboxed code). The SVG tree draws only a
 * `<g data-external="<id>">` placeholder sized to `box`; the host overlays the engine there.
 */
export interface ExternalSlot {
  readonly id: string;
  readonly type: ExternalType;
  /** Placement in figure coordinates (same space as the SVG viewBox). */
  readonly box: Box;
  /** The primitive's props as authored, validated against its generated schema. */
  readonly props: Readonly<Record<string, unknown>>;
  /** Current param values plus the model's derived numbers, refreshed after every `setParams`. */
  readonly scope: Readonly<Record<string, number>>;
}

const EXTERNAL_SET: ReadonlySet<string> = new Set(EXTERNAL_TYPES);

/** O(1). */
export const isExternalType = (type: string): type is ExternalType => EXTERNAL_SET.has(type);
