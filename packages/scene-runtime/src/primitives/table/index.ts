import type { PrimitiveDef } from "../types.js";
import { deriveTable } from "./derive.js";
import { describeTable } from "./describe.js";
import { renderTable } from "./render.js";

export const table: PrimitiveDef = { phase: 2, render: renderTable, derive: deriveTable, describe: describeTable };
