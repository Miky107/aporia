import { requireFrame, type Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { isFiniteNumber, type Props } from "../../props/read.js";
import { formatNumber } from "../../format/number.js";
import type { Lang } from "../../i18n/lang.js";
import { messagesOf } from "../../i18n/messages.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Derived, RenderCtx } from "../types.js";
import { linePath } from "../shared/path.js";
import { monoText } from "../shared/text.js";
import { color } from "../shared/tones.js";
import { derivedNumber } from "../shared/value.js";
import { derivePrediction } from "./derive.js";

const DASH = "5 4";

function polylineOf(value: unknown): Sample[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((p) =>
    Array.isArray(p) && isFiniteNumber(p[0]) && isFiniteNumber(p[1]) ? [{ x: p[0], y: p[1] }] : [],
  );
}

function ghost(props: Props, frame: Frame): VNode[] {
  const stroke = { stroke: color("tension"), fill: "none", "stroke-width": 1.5, "stroke-dasharray": DASH };
  const value = props["value"];
  const line = polylineOf(props["polyline"]);
  if (line.length > 1) {
    return [h("path", { d: linePath(line.map((p) => ({ x: frame.px(p.x), y: frame.py(p.y) }))), ...stroke })];
  }
  if (!isFiniteNumber(value)) return [];
  const y = frame.py(value);
  return [h("line", { x1: frame.plot.left, y1: y, x2: frame.plot.right, y2: y, ...stroke })];
}

/** Tension is never colour alone (ADR-029 §9): coral, dashed stroke and the word for "differs" or "matches". */
function verdict(props: Props, derived: Derived, frame: Frame, lang: Lang): VNode[] {
  const value = props["value"];
  if (!isFiniteNumber(value)) return [];
  const delta = derivedNumber(derived, "delta", 0);
  const text = messagesOf(lang).prediction(formatNumber(value, lang), derived["differs"] === 1, formatNumber(delta, lang));
  return [monoText({ x: frame.plot.right - 8, y: frame.py(value) - 6, "text-anchor": "end", fill: color("tension") }, text)];
}

export function renderPrediction(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "prediction-overlay");
  const derived = derivePrediction(props, ctx);
  const children = [...ghost(props, frame), ...verdict(props, derived, frame, ctx.lang)];
  return [h("g", { "data-primitive": "prediction-overlay", "data-id": String(props["id"]), ...ctx.clip, ...ctx.motion }, children)];
}
