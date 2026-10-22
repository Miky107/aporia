import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { columnsOf, rowsOf } from "./rows.js";

export const describeTable = (props: Props, _derived: unknown, ctx: RenderCtx): string =>
  message("describe.table", { rows: rowsOf(props), columns: columnsOf(props) }, ctx.locale);
