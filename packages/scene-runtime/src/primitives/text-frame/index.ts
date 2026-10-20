import type { PrimitiveDef } from "../types.js";
import { deriveTextFrame } from "./derive.js";
import { describeTextFrame } from "./describe.js";
import { renderTextFrame } from "./render.js";

export const textFrame: PrimitiveDef = { phase: 2, render: renderTextFrame, derive: deriveTextFrame, describe: describeTextFrame };
