import { requireFrame, type Frame } from "../../frame/index.js";
import { isFiniteNumber, type Props } from "../../props/read.js";
import { formatNumber } from "../../format/number.js";
import { message } from "../../a11y/template.js";
import type { MessageKey } from "../../i18n/messages.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Derived, RenderCtx } from "../types.js";
import { linePath } from "../shared/path.js";
import { monoText } from "../shared/text.js";
import { color } from "../shared/tones.js";
import { derivedNumber } from "../shared/value.js";
import { comparesToCurve, derivePrediction } from "./derive.js";
import { polylineOf } from "./polyline.js";

const DASH = "5 4";
/** Space kept between the verdict's baseline and the plot's top edge. */
const VERDICT_TOP = 14;

/** Where the verdict sits and the two sentences it chooses from. */
interface Verdict {
  readonly differs: MessageKey;
  readonly matches: MessageKey;
  readonly value: string;
  readonly y: number;
}
const NUMBER = { differs: "prediction.differs", matches: "prediction.matches" } as const;
const SHAPE = { differs: "prediction.shapeDiffers", matches: "prediction.shapeMatches" } as const;

function ghost(props: Props, frame: Frame): VNode[] {
  const stroke = {
    stroke: color("tension"),
    fill: "none",
    "stroke-width": 1.5,
    "stroke-dasharray": DASH,
  };
  const value = props["value"];
  const line = polylineOf(props["polyline"]);
  if (line.length > 1) {
    return [
      h("path", {
        d: linePath(line.map((p) => ({ x: frame.px(p.x), y: frame.py(p.y) }))),
        ...stroke,
      }),
    ];
  }
  if (!isFiniteNumber(value)) return [];
  const y = frame.py(value);
  return [h("line", { x1: frame.plot.left, y1: y, x2: frame.plot.right, y2: y, ...stroke })];
}

/** The verdict for a number at its height, or for a drawing compared with a curve at the end of the stroke. O(points). */
function verdictAt(props: Props, frame: Frame, ctx: RenderCtx): Verdict | undefined {
  const value = props["value"];
  if (isFiniteNumber(value))
    return { ...NUMBER, value: formatNumber(value, ctx.locale), y: frame.py(value) };
  const last = polylineOf(props["polyline"]).at(-1);
  if (!last || !comparesToCurve(props["compareTo"], ctx)) return undefined;
  return { ...SHAPE, value: "", y: frame.py(last.y) };
}

/**
 * Tension is never colour alone (ADR-029 §9): coral, dashed stroke and the word for "differs" or "matches". The verdict
 * is the answer, so it waits until derived values are no longer masked.
 */
function verdict(props: Props, derived: Derived, frame: Frame, ctx: RenderCtx): VNode[] {
  const at = verdictAt(props, frame, ctx);
  if (ctx.masked || !at || !Number.isFinite(at.y)) return [];
  const delta = formatNumber(derivedNumber(derived, "delta", 0), ctx.locale);
  const text = message(
    derived["differs"] === 1 ? at.differs : at.matches,
    { value: at.value, delta },
    ctx.locale,
  );
  const y = Math.max(at.y - 6, frame.plot.top + VERDICT_TOP);
  return [
    monoText({ x: frame.plot.right - 8, y, "text-anchor": "end", fill: color("tension") }, text),
  ];
}

export function renderPrediction(props: Props, ctx: RenderCtx): VNode[] {
  const frame = requireFrame(ctx.frame, "prediction-overlay");
  const derived = derivePrediction(props, ctx);
  const children = [...ghost(props, frame), ...verdict(props, derived, frame, ctx)];
  return [
    h(
      "g",
      {
        "data-primitive": "prediction-overlay",
        "data-id": String(props["id"]),
        ...ctx.clip,
        ...ctx.motion,
      },
      children,
    ),
  ];
}
