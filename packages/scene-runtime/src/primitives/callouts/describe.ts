import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

export const describeCallouts = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message("describe.callouts", { derived }, ctx.locale);
