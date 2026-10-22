import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { textOf } from "./source.js";

/** O(1) sentence from the catalog template. */
export const describeTextFrame = (props: Props, _derived: unknown, ctx: RenderCtx): string =>
  message("describe.text-frame", { text: { length: textOf(props, ctx).length } }, ctx.locale);
