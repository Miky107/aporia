/** Axis-aligned rectangle in SVG user units; always integer-valued when produced by this module. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A label to place next to an anchor point. */
export interface LabelRequest {
  readonly id: string;
  readonly anchor: { readonly x: number; readonly y: number };
  readonly width: number;
  readonly height: number;
  readonly priority?: number;
}

/** Result of placing one label; `candidate` indexes CANDIDATE order (0 right, 1 left, 2 above, 3 below, 4..7 diagonals). */
export interface LabelPlacement {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly candidate: number;
  readonly collides: boolean;
}

/** Thrown when layout constraints are cyclic, conflicting or self-referential. */
export class LayoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LayoutError";
  }
}
