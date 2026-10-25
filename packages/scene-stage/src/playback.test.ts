import { expect, it } from "vitest";
import { StagePlayer, mergeFrames } from "./playback.js";
import {
  sequence,
  tween,
  wait,
  type MotionFrame,
  type MotionClock,
} from "@aporia/scene-runtime/motion";
function clock() {
  let now = 0,
    id = 0;
  const pending = new Map<number, () => void>();
  const port: MotionClock = {
    now: () => now,
    request: (fn) => {
      pending.set(++id, fn);
      return id;
    },
    cancel: (key) => {
      pending.delete(key as number);
    },
  };
  return {
    port,
    step: (ms: number) => {
      now += ms;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((fn) => {
        fn();
      });
    },
    size: () => pending.size,
  };
}
it("reconstructs arbitrary states, cuts, reverses and interrupts from the displayed appearance", () => {
  const c = clock();
  let shown: MotionFrame = {};
  const presentation = {
      initial: "a",
      states: { a: { p: { x: 0 } }, b: { p: { x: 100 } }, c: { p: { x: 200 } } },
    },
    base = () => ({ p: { x: 0, opacity: 1 } });
  const player = new StagePlayer(presentation, c.port, {
    base,
    apply: (p) => {
      shown = p;
    },
  });
  player.go("b", true);
  player.seek(0.5);
  expect(shown["p"]?.["x"]).toBeCloseTo(50);
  player.go("c", true);
  expect(shown["p"]?.["x"]).toBeCloseTo(50);
  player.seek(0.5);
  expect(shown["p"]?.["x"]).toBeCloseTo(125);
  player.seek(1);
  expect(shown["p"]?.["x"]).toBe(200);
  player.reverse();
  c.step(650);
  expect(shown["p"]?.["x"]).toBe(50);
  player.go("a");
  expect(shown).toEqual({ p: { x: 0 } });
  expect(player.stateId()).toBe("a");
  expect(() => {
    player.go("missing");
  }).toThrow("unknown");
  player.dispose();
  expect(c.size()).toBe(0);
});
it("does not mutate state definitions or retain stale prior-state properties", () => {
  const c = clock(),
    states = { a: { p: { x: 0, opacity: 0 } }, b: { p: { x: 100 } }, c: {} };
  const p = new StagePlayer({ initial: "a", states }, c.port, {
    base: () => ({ p: { x: 10, opacity: 1 } }),
    apply: () => {},
  });
  p.go("b");
  expect(p.snapshot()).toEqual({ p: { x: 100 } });
  p.go("c");
  expect(p.snapshot()).toEqual({});
  expect(states.a.p.opacity).toBe(0);
  expect(() => {
    (p.snapshot() as Record<string, unknown>)["q"] = {};
  }).toThrow();
  p.dispose();
  expect(mergeFrames({ p: { x: 1 } }, { p: { y: 2 } })).toEqual({ p: { x: 1, y: 2 } });
});
it("freezes elapsed time offscreen and yields only manipulated targets", () => {
  const c = clock();
  const p = new StagePlayer(
    {
      initial: "a",
      states: { a: { p: { x: 0 }, q: { x: 0 } }, b: { p: { x: 100 }, q: { x: 100 } } },
    },
    c.port,
    { base: () => ({ p: { x: 0 }, q: { x: 0 } }), apply: () => {} },
  );
  p.go("b", true);
  c.step(200);
  p.pause();
  expect(c.size()).toBe(0);
  const before = p.snapshot();
  c.step(1000);
  expect(p.snapshot()).toBe(before);
  p.resume();
  const grabbed = p.snapshot()["p"];
  p.relinquish("p");
  c.step(700);
  expect(p.snapshot()["p"]).toEqual(grabbed);
  expect(p.snapshot()["q"]?.["x"]).toBe(100);
  p.dispose();
});
it("uses final state with reduced motion and restores saved state without autoplay", () => {
  const c = clock(),
    states = { a: { p: { x: 0 } }, b: { p: { x: 100 } } };
  const p = new StagePlayer({ initial: "b", states }, c.port, {
    base: () => ({ p: { x: 0 } }),
    apply: () => {},
    reducedMotion: true,
  });
  expect(p.snapshot()).toEqual(states.b);
  expect(c.size()).toBe(0);
  p.go("a", true);
  expect(p.snapshot()["p"]?.["x"]).toBe(0);
  expect(c.size()).toBe(0);
  p.dispose();
});
it("reconstructs a scheduled choreography and rejects competing writers before scheduling", () => {
  const c = clock(),
    states = { a: { p: { x: 0 } }, b: { p: { x: 100 } }, c: { p: { x: 200 } } };
  const clips = sequence(
    tween({ target: "p", property: "x", from: 0, to: 40, duration: 100 }),
    wait(20),
    tween({ target: "p", property: "x", from: 40, to: 100, duration: 100 }),
  );
  const p = new StagePlayer(
    {
      initial: "a",
      states,
      transitions: [
        { from: "a", to: "b", clips },
        {
          from: "b",
          to: "c",
          clips: sequence(tween({ target: "p", property: "x", to: 200, duration: 100 })),
        },
      ],
    },
    c.port,
    { base: () => ({ p: { x: 0 } }), apply: () => {} },
  );
  p.go("b", true);
  p.seek(0.5);
  expect(p.snapshot()["p"]?.["x"]).toBe(40);
  p.go("c", true);
  expect(p.snapshot()["p"]?.["x"]).toBe(40);
  p.seek(0.5);
  expect(p.snapshot()["p"]?.["x"]).toBe(120);
  p.dispose();
});
it("rebases the earliest scheduled lane rather than the first declared clip", () => {
  const c = clock();
  const plan = {
    kind: "parallel" as const,
    clips: [
      sequence(wait(100), tween({ target: "p", property: "x", from: 5, to: 10, duration: 100 })),
      tween({ target: "p", property: "x", from: 0, to: 5, duration: 100 }),
    ],
  };
  const p = new StagePlayer(
    {
      initial: "a",
      states: { a: { p: { x: 2 } }, b: { p: { x: 10 } } },
      transitions: [{ from: "a", to: "b", clips: plan }],
    },
    c.port,
    { base: () => ({ p: { x: 0 } }), apply: () => {} },
  );
  p.go("b", true);
  expect(p.snapshot()["p"]?.["x"]).toBe(2);
  p.seek(0.5);
  expect(p.snapshot()["p"]?.["x"]).toBe(5);
  p.seek(1);
  expect(p.snapshot()["p"]?.["x"]).toBe(10);
  p.dispose();
});
it("rejects transient tracks that cannot be reconstructed from the destination", () => {
  const c = clock();
  const states = { a: {}, b: { p: { x: 10 } } };
  const p = new StagePlayer(
    {
      initial: "a",
      states,
      transitions: [
        {
          from: "a",
          to: "b",
          clips: {
            kind: "parallel",
            clips: [
              tween({ target: "p", property: "x", to: 10, duration: 100 }),
              tween({ target: "p", property: "opacity", to: 0, duration: 100 }),
            ],
          },
        },
      ],
    },
    c.port,
    { base: () => ({ p: { x: 0, opacity: 1 } }), apply: () => {} },
  );
  expect(() => {
    p.go("b", true);
  }).toThrow("p.opacity");
  expect(p.stateId()).toBe("a");
  expect(c.size()).toBe(0);
  p.dispose();
});

it("uses shortest-arc camera orientation for equivalent antipodal endpoints", () => {
  const c = clock();
  let pose: MotionFrame = {};
  const player = new StagePlayer(
    {
      initial: "a",
      states: {
        a: { "_camera.space": { quaternion: [0, 0, 1, 0] } },
        b: { "_camera.space": { quaternion: [0, 0, -1, 0] } },
      },
    },
    c.port,
    {
      base: () => ({}),
      apply: (p) => {
        pose = p;
      },
    },
  );
  player.go("b", true);
  player.seek(0.5);
  expect(Math.hypot(...(pose["_camera.space"]?.["quaternion"] as number[]))).toBeCloseTo(1);
  player.seek(1);
  expect(pose["_camera.space"]?.["quaternion"]).toEqual([0, 0, -1, 0]);
  player.dispose();
});
it("rejects invalid intermediate appearance before changing or scheduling the current presentation", () => {
  const c = clock();
  const player = new StagePlayer(
    {
      initial: "a",
      states: { a: { p: { draw: 1 } }, b: { p: { draw: 1 } } },
      transitions: [
        {
          from: "a",
          to: "b",
          clips: {
            kind: "tween",
            target: "p",
            property: "draw",
            from: 1,
            to: 0,
            easing: "thereAndBack",
            duration: 1000,
          },
        },
      ],
    },
    c.port,
    {
      base: () => ({ p: { draw: 1 } }),
      apply: () => {},
      check: (pose) => {
        if (Number(pose["p"]?.["draw"]) < 0.1) throw new Error("Unsupported contour");
      },
    },
  );
  expect(() => {
    player.go("b", true);
  }).toThrow("Unsupported contour");
  expect(player.stateId()).toBe("a");
  expect(player.snapshot()).toEqual({ p: { draw: 1 } });
  expect(c.size()).toBe(0);
  player.dispose();
});

it("reaches implicit base properties continuously and refuses tracks without an absolute endpoint", () => {
  const c = clock();
  const player = new StagePlayer(
    {
      initial: "a",
      states: { a: { p: { x: 8 } }, b: {} },
      transitions: [
        { from: "a", to: "b", clips: tween({ target: "p", property: "x", to: 10, duration: 100 }) },
      ],
    },
    c.port,
    { base: () => ({ p: { x: 0 } }), apply: () => {} },
  );
  expect(() => {
    player.go("b", true);
  }).toThrow("p.x");
  expect(player.snapshot()).toEqual({ p: { x: 8 } });
  player.dispose();
  const valid = new StagePlayer({ initial: "a", states: { a: { p: { x: 8 } }, b: {} } }, c.port, {
    base: () => ({ p: { x: 0 } }),
    apply: () => {},
  });
  valid.go("b", true);
  valid.seek(0.999);
  expect(Number(valid.snapshot()["p"]?.["x"])).toBeLessThan(0.001);
  valid.seek(1);
  expect(valid.snapshot()).toEqual({});
  valid.dispose();
  const missing = new StagePlayer(
    {
      initial: "a",
      states: { a: {}, b: {} },
      transitions: [
        {
          from: "a",
          to: "b",
          clips: tween({ target: "unknown", property: "x", from: 0, to: 10, duration: 100 }),
        },
      ],
    },
    c.port,
    { base: () => ({}), apply: () => {} },
  );
  expect(() => {
    missing.go("b", true);
  }).toThrow("unknown.x");
  missing.dispose();
});
it("allows a transient emphasis that returns to its absolute endpoint", () => {
  const c = clock(),
    player = new StagePlayer(
      {
        initial: "a",
        states: { a: {}, b: {} },
        transitions: [
          {
            from: "a",
            to: "b",
            clips: tween({
              target: "p",
              property: "opacity",
              to: 0,
              duration: 100,
              easing: "thereAndBack",
            }),
          },
        ],
      },
      c.port,
      { base: () => ({ p: { opacity: 1 } }), apply: () => {} },
    );
  player.go("b", true);
  player.seek(0.5);
  expect(player.snapshot()["p"]?.["opacity"]).toBeCloseTo(0);
  player.seek(1);
  expect(player.snapshot()).toEqual({});
  player.dispose();
});

it("prepares transitions without touching appearance or allocating playback frames", () => {
  const c = clock(),
    frames: MotionFrame[] = [];
  const p = new StagePlayer(
    { initial: "a", states: { a: { dot: { x: 0 } }, b: { dot: { x: 100 } } } },
    c.port,
    {
      base: () => ({ dot: { x: 0 } }),
      apply: (frame) => {
        frames.push(frame);
      },
    },
  );
  const prepared = p.prepare("b", true);
  expect(p.stateId()).toBe("a");
  expect(p.snapshot()["dot"]?.["x"]).toBe(0);
  expect(c.size()).toBe(0);
  p.override("dot", { x: 30 });
  prepared();
  p.seek(0.5);
  expect(p.snapshot()["dot"]?.["x"]).toBe(65);
  p.dispose();
  const count = frames.length;
  prepared();
  expect(frames).toHaveLength(count);
});

it("rebases a prepared transition when a model baseline changed without a visual override", () => {
  const c = clock();
  let x = 0;
  const p = new StagePlayer({ initial: "a", states: { a: {}, b: { dot: { x: 10 } } } }, c.port, {
    base: () => ({ dot: { x } }),
    apply: () => {},
  });
  const prepared = p.prepare("b", true);
  x = 5;
  prepared();
  expect(p.snapshot()["dot"]?.["x"]).toBe(5);
  p.seek(0.5);
  expect(p.snapshot()["dot"]?.["x"]).toBe(7.5);
  p.dispose();
});
