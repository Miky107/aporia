import {
  parallel,
  sequence,
  tween,
  wait,
  keyframes,
  type MotionPlan,
} from "@aporia/scene-runtime/motion";
import type { MathGraphic, Matrix2, Point } from "../types.js";
import { inverse, transform, multiply } from "../geometry/affine.js";

export interface PartMatch {
  readonly from: string;
  readonly to: string;
  readonly bend?: readonly [number, number];
}
/** Semantic ids win; textual matching must be explicitly requested and unambiguous. */
export function matchParts(
  source: { parts: Readonly<Record<string, string>> },
  target: { parts: Readonly<Record<string, string>> },
  options: { map?: Readonly<Record<string, string>>; byText?: boolean } = {},
): PartMatch[] {
  const result: PartMatch[] = [],
    used = new Set<string>();
  for (const [from, text] of Object.entries(source.parts)) {
    const candidates = matchingCandidates({ from, text, target: target.parts, options });
    checkAmbiguity(candidates, used);
    const to = candidates[0];
    if (!to) continue;
    if (!Object.hasOwn(target.parts, to)) throw new Error("unknown mathematical target part");
    used.add(to);
    result.push({ from, to });
  }
  if (Object.keys(options.map ?? {}).some((id) => !Object.hasOwn(source.parts, id)))
    throw new Error("unknown mathematical source part");
  return result;
}
function checkAmbiguity(candidates: readonly string[], used: ReadonlySet<string>): void {
  if (candidates.length > 1 || (candidates.length > 0 && used.has(candidates[0] ?? "")))
    throw new Error("ambiguous mathematical correspondence");
}
function matchingCandidates(input: {
  from: string;
  text: string;
  target: Readonly<Record<string, string>>;
  options: { map?: Readonly<Record<string, string>>; byText?: boolean };
}): string[] {
  const explicit = input.options.map?.[input.from];
  if (explicit) return [explicit];
  if (Object.hasOwn(input.target, input.from)) return [input.from];
  return input.options.byText
    ? Object.keys(input.target).filter((id) => input.target[id] === input.text)
    : [];
}
export interface FormulaPose {
  readonly id: string;
  readonly graphic: MathGraphic;
  readonly matrix: Matrix2;
  readonly fontSize: number;
}
function center(pose: FormulaPose, id: string): Point {
  const b = pose.graphic.partBounds[id];
  if (!b) throw new Error(`unmeasured mathematical part: ${id}`);
  return transform(pose.matrix, {
    x: (b.x + b.width / 2) * pose.fontSize,
    y: (b.y + b.height / 2) * pose.fontSize,
  });
}
/** Move corresponding terms, clear outgoing notation, then expose the destination. */
export function matchFormula(
  from: FormulaPose,
  to: FormulaPose,
  matches: readonly PartMatch[],
  duration = 1200,
): MotionPlan {
  const inv = inverse(from.matrix);
  if (!inv || !matches.length)
    throw new Error("formula correspondence needs an invertible source and matched parts");
  const moves = matches.flatMap((match) => partMoves(from, to, match, duration));
  return parallel(
    ...moves,
    sequence(
      wait(duration * 0.75),
      tween({ target: from.id, property: "opacity", to: 0, duration: duration * 0.1 }),
    ),
    sequence(
      wait(duration * 0.85),
      tween({ target: to.id, property: "opacity", from: 0, to: 1, duration: duration * 0.15 }),
    ),
  );
}

function partMoves(
  from: FormulaPose,
  to: FormulaPose,
  match: PartMatch,
  duration: number,
): MotionPlan[] {
  const inv = inverse(from.matrix) as Matrix2;
  const a = transform(inv, center(from, match.from)),
    b = transform(inv, center(to, match.to));
  const relative = multiply(inv, to.matrix),
    ratio = to.fontSize / from.fontSize;
  if (!Number.isFinite(ratio) || ratio <= 0)
    throw new Error("formula matching needs positive font sizes");
  return [
    tween({
      target: `${from.id}.${match.from}`,
      property: "affine",
      from: [1, 0, 0, 1, 0, 0],
      to: [
        relative[0] * ratio,
        relative[1] * ratio,
        relative[2] * ratio,
        relative[3] * ratio,
        0,
        0,
      ],
      duration: duration * 0.8,
    }),
    ...termPath(
      `${from.id}.${match.from}`,
      { x: b.x - a.x, y: b.y - a.y },
      match.bend,
      duration * 0.8,
    ),
  ];
}
function termPath(
  target: string,
  delta: Point,
  bend: readonly [number, number] | undefined,
  duration: number,
): MotionPlan[] {
  return (["x", "y"] as const).map((property, index) =>
    bend
      ? keyframes({
          target,
          property,
          duration,
          easing: "linear",
          values: Array.from(
            { length: 9 },
            (_, i) => (delta[property] * i) / 8 + Math.sin((Math.PI * i) / 8) * (bend[index] ?? 0),
          ),
        })
      : tween({ target, property, from: 0, to: delta[property], duration }),
  );
}
