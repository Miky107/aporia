import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

export const describeIllustration = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message("describe.illustration", { derived }, ctx.locale);
