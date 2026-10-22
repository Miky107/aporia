import { compile } from "@aporia/core";
import { expect, it } from "vitest";
import { SPATIAL } from "../../evals/ideas/spatial.js";

type ObjectSpec = Record<string, unknown> & { id: string };
const frame = (
  SPATIAL.find((item) => item.id === "bridge")?.spec["primitives"] as { objects: ObjectSpec[] }[]
)[0];
if (!frame) throw new Error("missing bridge");
const objects = frame.objects;
const item = (id: string): ObjectSpec => {
  const found = objects.find((object) => object.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const n = (value: unknown, load: number): number => {
  if (typeof value === "number") return value;
  if (typeof value !== "string") throw new Error("missing coordinate");
  const expression = compile(value);
  if (!expression.ok) throw expression.error;
  return expression.value.run({ params: { load } });
};
const points = (object: ObjectSpec, field: string): unknown[][] => object[field] as unknown[][];
const coordinate = (object: ObjectSpec, field: string, index: number, load = 0): number =>
  n((object[field] as unknown[])[index], load);

it("keeps both main cables attached to each tower crossbar", () => {
  for (const crossbar of objects.filter((object) => object.id.startsWith("cross"))) {
    const x = coordinate(crossbar, "position", 0);
    const center = coordinate(crossbar, "position", 1);
    const halfHeight = coordinate(crossbar, "size", 1) / 2;
    for (const cable of objects.filter((object) => object.id.startsWith("cable"))) {
      const anchor = points(cable, "path").find((p) => n(p[0], 0) === x);
      expect(anchor).toBeDefined();
      expect(Math.abs(n(anchor?.[1], 0) - center)).toBeLessThanOrEqual(halfHeight);
    }
  }
});

it.each([0, 1, 2])("keeps hangers and load in contact with the deck at load %s", (load) => {
  const upperAt = (x: number): number =>
    Math.max(
      ...points(item("deck"), "outline")
        .filter((p) => n(p[0], load) === x)
        .map((p) => n(p[1], load)),
    );
  for (const hanger of objects.filter((object) => object.id.startsWith("hanger"))) {
    const bottom = points(hanger, "path")[0];
    if (!bottom) throw new Error("missing hanger endpoint");
    expect(n(bottom[1], load)).toBeCloseTo(upperAt(n(bottom[0], load)));
  }
  const weight = item("weight");
  const bottom = coordinate(weight, "position", 1, load) - coordinate(weight, "size", 1, load) / 2;
  expect(bottom).toBeCloseTo(upperAt(coordinate(weight, "position", 0, load)));
});
