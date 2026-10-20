import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { textOf } from "./source.js";

/** O(1) sentence from the catalog template. */
export const describeTextFrame = (props: Props, _derived: unknown, ctx: RenderCtx): string =>
  fillDescribe(PRIMITIVES["text-frame"].a11y.describe, { text: { length: textOf(props, ctx).length } }, ctx.lang);
