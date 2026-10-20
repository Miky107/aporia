import type { PrimitiveDef } from "../types.js";
import { deriveTimeline } from "./derive.js";
import { describeTimeline } from "./describe.js";
import { renderTimeline } from "./render.js";

export const timeline: PrimitiveDef = { phase: 2, render: renderTimeline, derive: deriveTimeline, describe: describeTimeline };
