import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../../contracts.js";
import { catalog, riemannSpec } from "../testing/fixtures.js";
import { dynamicSources, toneWhenTones } from "./dynamic.js";

type Primitive = SceneSpec["primitives"][number];
const withPrimitive = (p: Primitive): SceneSpec => ({
  ...riemannSpec,
  primitives: [...riemannSpec.primitives, p],
});

describe("dynamicSources", () => {
  it("collects toneWhen conditions and template slots, skipping code", () => {
    const spec = withPrimitive({
      type: "point",
      id: "pt",
      on: "ax",
      label: "P {{$n | 1}} · {{$n > 2 ? 'ok' : 'low'}}",
      toneWhen: { when: "$n > 3", then: "tension" },
    });
    const sources = dynamicSources(spec).map((s) => s.source);
    expect(sources).toEqual(expect.arrayContaining(["$n > 3", "$n", "$n > 2"]));
    const code = withPrimitive({ type: "code", id: "c", source: "x = {{y}}" });
    expect(dynamicSources(code)).toEqual([]);
  });
});

describe("toneWhenTones", () => {
  it("accepts tones the primitive takes and flags the rest", () => {
    const ok = withPrimitive({
      type: "point",
      id: "pt",
      on: "ax",
      toneWhen: { when: "$n > 2", then: "tension" },
    });
    expect(toneWhenTones.check(ok, { catalog })).toEqual([]);
    const bad = withPrimitive({
      type: "point",
      id: "pt",
      on: "ax",
      toneWhen: { when: "$n > 2", then: "tension", else: "nope" },
    });
    expect(toneWhenTones.check(bad, { catalog }).map((v) => v.message)).toEqual([
      expect.stringContaining("'nope'"),
    ]);
  });
});
