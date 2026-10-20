import type { Derived } from "../primitives/types.js";
import type { Props } from "../props/read.js";
import type { Piece } from "../paint.js";
import type { Params } from "../model/index.js";
import type { Trajectory } from "../simulation/types.js";
import type { AnnotationNodes } from "./annotate.js";
import type { RenderResult } from "./settings.js";

/** The state one paint leaves behind; the next update reuses what it did not invalidate. */
export interface Snapshot {
  readonly params: Params;
  readonly revealed: ReadonlySet<string>;
  readonly props: readonly Props[];
  readonly pieces: readonly Piece[];
  readonly annotations: AnnotationNodes;
  readonly trajectory: Trajectory | undefined;
  readonly modelDerived: Readonly<Record<string, number>>;
  readonly result: RenderResult;
}

/** `model.derived` numbers out of the published `model` entry. O(d). */
export function numbersOf(derived: Derived | undefined): Record<string, number> {
  return Object.fromEntries(Object.entries(derived ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}
