import { message } from "../../a11y/template.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

export const describeCode = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message("describe.code", { lang: asString(props["lang"], "plain"), derived }, ctx.locale);
