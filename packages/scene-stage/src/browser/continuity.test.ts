// @vitest-environment jsdom
import { expect, it } from "vitest";
import { mountStage } from "./mount.js";
import { compileStage } from "../compile.js";
import { compatibleAppearance } from "./continuity.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 390,
  height: 280,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    accent: "#118899",
    muted: "#888888",
    tension: "#aa5533",
    background: "#ffffff",
  },
};
function clock() {
  let now = 0;
  const pending = new Set<() => void>();
  return {
    port: {
      now: () => now,
      request: (cb: () => void) => {
        pending.add(cb);
        return cb;
      },
      cancel: (id: unknown) => {
        pending.delete(id as () => void);
      },
    },
    count: () => pending.size,
    step: (ms: number) => {
      now += ms;
      const jobs = [...pending];
      pending.clear();
      jobs.forEach((cb) => {
        cb();
      });
    },
  };
}
it("prepares a held frame, activates from the latest pose, then reconstructs the exact destination", () => {
  const c = clock(),
    host = document.createElement("div"),
    nextHost = document.createElement("div"),
    spec = { nodes: [{ id: "mark", kind: "circle", x: 10, y: 50 }] },
    states = { a: {}, b: { mark: { x: 110 } }, c: { mark: { x: 210 } } },
    old = mountStage(host, spec, {
      context,
      clock: c.port,
      presentation: { initial: "a", states },
    }),
    next = mountStage(nextHost, spec, {
      context,
      clock: c.port,
      presentation: { initial: "c", states },
    });
  old.present("b", true);
  old.seek(0.5);
  const appearance = old.appearance?.();
  if (!appearance) throw new Error("missing appearance");
  const handoff = next.prepareHandoff?.(appearance);
  expect(next.snapshot()["mark"]?.["x"]).toBe(210);
  old.dispose();
  handoff?.commit();
  expect(next.snapshot()["mark"]?.["x"]).toBe(60);
  expect(c.count()).toBe(0);
  c.step(5000);
  expect(next.snapshot()["mark"]?.["x"]).toBe(60);
  handoff?.activate();
  c.step(325);
  expect(next.snapshot()["mark"]?.["x"]).toBeCloseTo(135);
  c.step(325);
  expect(next.snapshot()).toEqual(states.c);
  next.dispose();
  expect(c.count()).toBe(0);
});
it("cuts reduced motion directly to the same final pose", () => {
  const old = mountStage(
      document.createElement("div"),
      { nodes: [{ id: "mark", kind: "circle" }] },
      { context },
    ),
    next = mountStage(
      document.createElement("div"),
      { nodes: [{ id: "mark", kind: "circle" }] },
      {
        context,
        reducedMotion: true,
        presentation: { initial: "b", states: { b: { mark: { x: 200 } } } },
      },
    );
  const source = old.appearance?.();
  if (!source) throw new Error("missing appearance");
  next.prepareHandoff?.(source)?.commit();
  expect(next.snapshot()["mark"]?.["x"]).toBe(200);
  old.dispose();
  next.dispose();
});
it("refuses identities whose shape, ancestry or coordinate system changed", () => {
  const before = compileStage({
      nodes: [
        { id: "a", kind: "group" },
        { id: "b", kind: "group" },
        { id: "mark", kind: "circle", parent: "a" },
      ],
    }),
    next = compileStage({
      nodes: [
        { id: "a", kind: "group" },
        { id: "b", kind: "group" },
        { id: "mark", kind: "circle", parent: "b" },
      ],
    });
  expect(
    compatibleAppearance({ stage: before, frame: { mark: { x: 20 } } }, next, { mark: { x: 0 } }),
  ).toEqual({});
  const changed = compileStage({ nodes: [{ id: "mark", kind: "text", text: "new" }] });
  expect(
    compatibleAppearance({ stage: before, frame: { mark: { x: 20 } } }, changed, {
      mark: { x: 0 },
    }),
  ).toEqual({});
});
it("validates before mutating any candidate or source view", () => {
  const old = mountStage(
      document.createElement("div"),
      { nodes: [{ id: "mark", kind: "circle" }] },
      { context, presentation: { initial: "a", states: { a: {} } } },
    ),
    next = mountStage(
      document.createElement("div"),
      { nodes: [{ id: "mark", kind: "circle" }] },
      {
        context,
        presentation: {
          initial: "b",
          states: { a: {}, b: { mark: { x: 100 } } },
          transitions: [
            {
              from: "a",
              to: "b",
              clips: { kind: "tween", target: "mark", property: "x", to: 50, duration: 500 },
            },
          ],
        },
      },
    );
  const source = old.appearance?.(),
    before = next.snapshot();
  if (!source) throw new Error("missing appearance");
  expect(() => next.prepareHandoff?.(source)).toThrow("absolute state");
  expect(next.snapshot()).toBe(before);
  old.dispose();
  next.dispose();
});
