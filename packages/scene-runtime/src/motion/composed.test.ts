import { expect, it } from "vitest";
import {
  compileMotion,
  sampleMotion,
  sequence,
  parallel,
  stagger,
  tween,
  wait,
  marker,
  keyframes,
  mix,
  quaternionMix,
  positiveMix,
  easingAt,
  createMotion,
  motionCursor,
  type MotionClock,
} from "./index.js";

const move = (to: number, duration = 100) =>
  tween({ target: "point", property: "x", to, duration, easing: "linear" });
const base = { point: { x: 0, opacity: 1 } };
it("keeps camera distances positive through anticipation and overshoot", () => {
  for (const easing of ["anticipate", "overshoot", "thereAndBack"] as const) {
    const plan = compileMotion(
      tween({
        target: "camera",
        property: "distance",
        from: 100,
        to: 0.01,
        duration: 1000,
        easing,
        interpolation: "positive",
      }),
    );
    for (let ms = 0; ms <= 1000; ms += 10)
      expect(Number(sampleMotion(plan, ms)["camera"]?.["distance"])).toBeGreaterThan(0);
  }
  expect(positiveMix(2, 8, 0.5)).toBeCloseTo(4);
  expect(positiveMix(0.01, 100, 0)).toBe(0.01);
  expect(positiveMix(0.01, 100, 1)).toBe(100);
  expect(() => positiveMix(0, 2, 0.5)).toThrow("positive");
});
it("samples active tracks during playback and reconstructs backward seeks", () => {
  const c = compileMotion(sequence(wait(10), move(10), move(20, 0), wait(10), move(30)), base);
  const cursor = motionCursor(c);
  for (const ms of [0, 5, 10, 20, 110, 115, 120, 150, 220, 100, 0, 220]) {
    expect(cursor.sample(ms)).toEqual(sampleMotion(c, ms));
    expect(cursor.activeCount).toBeLessThanOrEqual(1);
  }
  expect(() => cursor.sample(NaN)).toThrow("time");
});
it("snapshots caller data and keeps the baseline before a delayed explicit start", () => {
  const input = { a: { position: [0, 1] } };
  const endpoint = [2, 3];
  const c = compileMotion(
    sequence(
      wait(10),
      tween({ target: "a", property: "position", from: [1, 2], to: endpoint, duration: 10 }),
    ),
    input,
  );
  input.a.position[0] = 9;
  endpoint[0] = 99;
  expect(sampleMotion(c, 0).a?.position).toEqual([0, 1]);
  expect(sampleMotion(c, 20).a?.position).toEqual([2, 3]);
});
it("reconstructs arbitrary samples across sequences, holds and parallel tracks", () => {
  const compiled = compileMotion(
    sequence(
      move(10),
      marker("hold"),
      wait(50),
      parallel(move(20), tween({ target: "point", property: "opacity", to: 0, duration: 50 })),
    ),
    base,
  );
  expect(compiled.duration).toBe(250);
  expect(compiled.markers).toEqual({ hold: 100 });
  expect(sampleMotion(compiled, 200).point).toEqual({ x: 15, opacity: 0 });
  expect(sampleMotion(compiled, 50).point?.x).toBe(5);
  expect(sampleMotion(compiled, 125).point?.x).toBe(10);
  expect(sampleMotion(compiled, 250).point?.x).toBe(20);
  expect(sampleMotion(compiled, -1).point?.x).toBe(0);
});
it("stagger uses a start-to-start delay and permits distinct properties", () => {
  const c = compileMotion(
    stagger(
      30,
      move(10),
      tween({
        target: "other",
        property: "x",
        from: 0,
        to: 1,
        duration: 100,
        easing: "linear",
      }),
    ),
    base,
  );
  expect(c.duration).toBe(130);
  expect(sampleMotion(c, 80).other?.x).toBe(0.5);
  expect(() => compileMotion(parallel(move(2), move(3)), base)).toThrow("conflicting");
});
it("resolves returning clips and explicit keyframes without cumulative drift", () => {
  const c = compileMotion(
    sequence(
      tween({ target: "point", property: "x", to: 10, duration: 100, easing: "thereAndBack" }),
      move(20),
    ),
    base,
  );
  expect(sampleMotion(c, 50).point?.x).toBe(10);
  expect(sampleMotion(c, 150).point?.x).toBe(10);
  const k = compileMotion(
    keyframes({ target: "a", property: "x", values: [0, 2, -2], duration: 200, easing: "linear" }),
  );
  expect(sampleMotion(k, 150).a?.x).toBe(0);
  expect(sampleMotion(k, 1000).a?.x).toBe(-2);
  expect(() => keyframes({ target: "a", property: "x", values: [0], duration: 1 })).toThrow();
});
it("allows geometric overshoot and color bounds while preserving quaternion rotation", () => {
  expect(easingAt("overshoot", 0.5)).toBeGreaterThan(1);
  expect(easingAt("anticipate", 0.2)).toBeLessThan(0);
  expect(mix([0, 1], [10, 2], 1.2)).toEqual([12, 2.2]);
  expect(mix("#000000", "#ffffff", 2)).toBe("#ffffffff");
  expect(mix("first", "second", 0.5)).toBe("first");
  expect(mix("first", "second", 1)).toBe("second");
  const q = quaternionMix([0, 0, 0, 1], [0, 0, 1, 0], 0.5);
  expect(q[2]).toBeCloseTo(Math.SQRT1_2);
  expect(quaternionMix([0, 0, 0, 1], [0, 0, 0, -1], 0.5)).toEqual([0, 0, 0, 1]);
  expect(() => quaternionMix([0], [1], 0)).toThrow();
  expect(() => quaternionMix([0, 0, 0, 0], [0, 0, 0, 1], 0)).toThrow();
  for (const name of [
    "linear",
    "smooth",
    "easeIn",
    "easeOut",
    "easeInOut",
    "anticipate",
    "overshoot",
    "step",
  ] as const) {
    expect(easingAt(name, 0)).toBeCloseTo(0);
    expect(easingAt(name, 1)).toBeCloseTo(1);
  }
});
it("refuses malformed, oversized and unbounded plans before scheduling", () => {
  expect(() => compileMotion(move(1))).toThrow("endpoints");
  expect(() => compileMotion(move(Infinity), base)).toThrow("endpoints");
  expect(() => compileMotion(move(1, -1), base)).toThrow("duration");
  expect(() => compileMotion(sequence(marker("x"), marker("x")))).toThrow("marker");
  expect(() => compileMotion(parallel(...Array.from({ length: 1025 }, () => wait(0))))).toThrow(
    "budget",
  );
  expect(() => compileMotion(sequence(wait(40000), wait(40000)))).toThrow("budget");
  expect(() => sampleMotion(compileMotion(wait(1)), NaN)).toThrow("time");
  expect(() => mix([0], [0, 1], 0)).toThrow("topology");
  expect(() => mix(0, 1, NaN)).toThrow();
});
it("uses the owner's clock, hidden lifecycle and reduced motion for a whole composition", () => {
  let now = 0,
    next = 0;
  const callbacks = new Map<number, () => void>();
  const clock: MotionClock = {
    now: () => now,
    request: (cb) => {
      callbacks.set(++next, cb);
      return next;
    },
    cancel: (id) => {
      callbacks.delete(id as number);
    },
  };
  let value = 0;
  const owner = createMotion(clock);
  const t = owner.compose(sequence(move(10), move(20)), {
    baseline: base,
    apply: (f) => {
      value = Number(f.point?.x);
    },
  });
  t.play();
  now = 50;
  const scheduled = [...callbacks.values()];
  callbacks.clear();
  scheduled.forEach((cb) => {
    cb();
  });
  expect(value).toBe(5);
  t.pause();
  now = 500;
  t.resume();
  expect(t.sample(150).point?.x).toBe(15);
  t.reverse();
  t.seek(0.75);
  expect(value).toBe(15);
  t.finish();
  expect(value).toBe(20);
  owner.dispose();
  expect(callbacks.size).toBe(0);
  createMotion(clock, true)
    .compose(move(10), {
      baseline: base,
      apply: (f) => {
        value = Number(f.point?.x);
      },
    })
    .play();
  expect(value).toBe(10);
});

it("preserves authored color endpoint identities through six- and eight-digit interpolation", () => {
  expect(mix("#3366FF", "#ee6633", 0)).toBe("#3366FF");
  expect(mix("#3366FF", "#ee6633", 1)).toBe("#ee6633");
  expect(mix("#3366ff80", "#ee6633", 0.5)).toMatch(/^#[a-f0-9]{8}$/);
  expect(mix("#3366ff80", "#ee6633", 1)).toBe("#ee6633");
});
