import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import { columnsOf, rowsOf } from "./rows.js";

export const describeTable = (props: Props): string =>
  fillDescribe(PRIMITIVES.table.a11y.describe, { rows: rowsOf(props), columns: columnsOf(props) });
