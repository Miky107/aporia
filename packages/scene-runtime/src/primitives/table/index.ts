import type { PrimitiveDef } from "../types.js";
import { deriveTable } from "./derive.js";
import { describeTable } from "./describe.js";
import { tableCtx } from "./geometry.js";
import { renderTable } from "./render.js";

export const table: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => renderTable(props, tableCtx(props, ctx)),
  derive: deriveTable,
  describe: describeTable,
};
