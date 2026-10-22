import { structureCtx } from "../callouts/column.js";
import type { PrimitiveDef } from "../types.js";
import { deriveAnnotatedText } from "./derive.js";
import { describeAnnotatedText } from "./describe.js";
import { renderAnnotatedText } from "./render.js";

export const annotatedText: PrimitiveDef = {
  phase: 3,
  render: (props, ctx) => renderAnnotatedText(props, structureCtx(props, ctx)),
  derive: deriveAnnotatedText,
  describe: describeAnnotatedText,
};
