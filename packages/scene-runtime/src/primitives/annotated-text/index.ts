import type { PrimitiveDef } from "../types.js";
import { deriveAnnotatedText } from "./derive.js";
import { describeAnnotatedText } from "./describe.js";
import { renderAnnotatedText } from "./render.js";

export const annotatedText: PrimitiveDef = { phase: 3, render: renderAnnotatedText, derive: deriveAnnotatedText, describe: describeAnnotatedText };
