import { describe, expect, it } from "vitest";
import { FIGURES, isRecord, type Json } from "./fixtures.js";

type Pt = readonly [number, number];
/** A part's id and its corners as drawn at one angle. */
type Placed = readonly [id: string, corners: readonly Pt[]];

/** Units of air every part keeps from the edges of its drawing. */
const AIR = 12;
/** Every angle the lever's slider reaches (0 to 60 in steps of 5), the steep tour step included. */
const ANGLES = Array.from({ length: 13 }, (_, i) => i * 5);

const records = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** O(1) The corners of a rect part, or the points of a polygon part. */
function cornersOf(p: Json): Pt[] {
  if (Array.isArray(p["points"])) return p["points"] as Pt[];
  const n = (k: string): number => Number(p[k]);
  const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
  return [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ];
}

/** O(1) `pt` turned by `-deg` about `c`, as SVG's `rotate(-deg)` draws it (y grows down). */
function turn([x, y]: Pt, [cx, cy]: Pt, deg: number): Pt {
  const t = (-deg * Math.PI) / 180;
  return [
    cx + (x - cx) * Math.cos(t) - (y - cy) * Math.sin(t),
    cy + (x - cx) * Math.sin(t) + (y - cy) * Math.cos(t),
  ];
}

/** O(parts) Each part of the lever at `angle`: fixed parts as written, the arm's children turned about its pivot. */
function placedAt(lever: Json, angle: number): Placed[] {
  return records(lever["parts"]).flatMap((p): Placed[] => {
    const transform = isRecord(p["transform"]) ? p["transform"] : undefined;
    if (!transform) return [[String(p["id"]), cornersOf(p)]];
    expect(transform["rotate"]).toBe("-$angle");
    const about = transform["about"] as Pt;
    return records(p["children"]).map((c): Placed => [
      String(c["id"]),
      cornersOf(c).map((pt) => turn(pt, about, angle)),
    ]);
  });
}

/** O(angles × parts) The corners of part `id` (every part when undefined) across every angle of the slider. */
const cornersAcross = (lever: Json, id?: string): Pt[] =>
  ANGLES.flatMap((a) =>
    placedAt(lever, a)
      .filter(([k]) => id === undefined || k === id)
      .flatMap(([, c]) => c),
  );

describe("dev-host lever fixtures", () => {
  const levers = FIGURES.filter((f) => f.title === "Lever" || f.title === "Palanca").map(
    (f) =>
      records(isRecord(f.spec) ? f.spec["primitives"] : undefined).find(
        (p) => p["type"] === "illustration",
      ) ?? {},
  );

  it("keep every part inside the drawing at every angle the slider reaches, the steep tour step included", () => {
    expect(levers).toHaveLength(2);
    for (const lever of levers) {
      const [w, h] = (lever["viewBox"] ?? [0, 0]) as Pt;
      const pts = cornersAcross(lever);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      expect(pts.length).toBeGreaterThan(0);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(AIR);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(AIR);
      expect(Math.max(...xs)).toBeLessThanOrEqual(w - AIR);
      expect(Math.max(...ys)).toBeLessThanOrEqual(h - AIR);
    }
  });

  it("keep the beam's short end above the ground's top at every angle, so it never cuts through the ground", () => {
    for (const lever of levers) {
      const groundTop = Math.min(...cornersAcross(lever, "ground").map((p) => p[1]));
      const beam = cornersAcross(lever, "beam");
      expect(Number.isFinite(groundTop) && beam.length > 0).toBe(true);
      expect(Math.max(...beam.map((p) => p[1]))).toBeLessThan(groundTop);
    }
  });
});
