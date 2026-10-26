// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { prepareSession } from "./prepare-session.js";
import { openSession, type SessionOptions } from "./session.js";
import { textFor } from "../shared/i18n.js";
import { contentDiagram } from "./content.test-fixture.js";
import { publicationState } from "./publication-state.js";
function options(): SessionOptions {
  const host = document.createElement("div"),
    layer = document.createElement("div");
  host.textContent = "Previous figure";
  document.body.append(host, layer);
  return {
    host,
    layer,
    width: 390,
    height: 300,
    text: textFor({ locale: "en" }),
    assets: {},
    phase: "exploring",
    reducedMotion: true,
    meta: {
      project: "test",
      figure: 1,
      version: 2,
      state: "exploring",
      trail: [],
      added: [],
      display: "inline",
      localization: { locale: "en" },
      spec: {
        version: "2",
        model: {
          kind: "function",
          expr: "x",
          domain: [0, 3],
          params: { p: { init: 2, range: [0, 3], step: 0.1 } },
          checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
        },
        primitives: [
          {
            id: "frame",
            type: "axes",
            x: { range: [0, 3], label: "Position" },
            y: { range: [0, 3], label: "Value" },
          },
          { id: "curve", type: "curve", on: "frame", of: "model" },
        ],
      },
    },
    onChange: vi.fn(),
    onSelect: vi.fn(),
    onDegrade: vi.fn(),
    onHeight: vi.fn(),
  };
}
afterEach(() => {
  document.body.replaceChildren();
});
it("keeps current content and events intact until preparation commits, including later resizes", async () => {
  const input = options();
  let ready = (): void => {};
  const gate = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const pending = prepareSession(input, async (next) => {
    next.onChange();
    await gate;
    return openSession(next);
  });
  expect(input.host.textContent).toBe("Previous figure");
  expect(input.onChange).not.toHaveBeenCalled();
  ready();
  const prepared = await pending;
  expect(input.host.textContent).toBe("Previous figure");
  prepared.commit(input.host, input.layer);
  expect(input.host.textContent).toContain("Position");
  prepared.session.resize(500, 320);
  expect(input.host.contains(prepared.session.scene.root)).toBe(true);
  expect(input.host.querySelector("svg")?.getAttribute("width")).toBe("500");
  prepared.dispose();
  expect(document.body.children).toHaveLength(2);
});
it("removes incomplete resources and leaves the current drawing on preparation failure", async () => {
  const input = options();
  await expect(
    prepareSession(input, () => Promise.reject(new Error("resource missing"))),
  ).rejects.toThrow("resource missing");
  expect(input.host.textContent).toBe("Previous figure");
  expect(document.body.children).toHaveLength(2);
});

it("fits mixed content before accepting a replacement while retaining the old view", async () => {
  const input = options();
  const prepared = await prepareSession({
    ...input,
    height: 359,
    maxHeight: 620,
    meta: { ...input.meta, spec: contentDiagram },
  });
  expect(input.host.textContent).toBe("Previous figure");
  expect(prepared.session.scene.instance.degradation.rung).toBe("none");
  const published = publicationState(prepared.session, {
    retained: {
      model: {
        phase: "exploring",
        title: "Diagram",
        trail: [],
        meta: { ...input.meta, spec: contentDiagram },
      },
      params: {},
      view: {},
    },
    initialView: undefined,
    width: 390,
    maxHeight: 620,
  });
  expect(published.height).toBe(620);
  expect(prepared.session.scene.instance.degradation.rung).toBe("none");
  prepared.commit(input.host, input.layer);
  expect(input.host.querySelector('[data-primitive="graph-nodes"]')).not.toBeNull();
  prepared.dispose();
});
it("restores both visible layers when adoption fails after moving the prepared drawing", async () => {
  const input = options();
  input.layer.textContent = "Previous external";
  const prepared = await prepareSession(input);
  const replace = input.layer.replaceChildren.bind(input.layer);
  vi.spyOn(input.layer, "replaceChildren")
    .mockImplementationOnce(() => {
      input.layer.textContent = "Incomplete external";
      throw new Error("Cannot adopt layer");
    })
    .mockImplementation(replace);
  expect(() => {
    prepared.commit(input.host, input.layer);
  }).toThrow("Cannot adopt layer");
  expect(input.host.textContent).toBe("Previous figure");
  expect(input.layer.textContent).toBe("Previous external");
  prepared.dispose();
  expect(document.body.children).toHaveLength(2);
});
it("retains supported fallbacks on first opening but refuses degraded replacements", async () => {
  const input = options();
  const degraded: typeof openSession = async (next) => {
    const session = await openSession(next);
    next.onDegrade("Unavailable engine");
    return session;
  };
  await expect(prepareSession(input, degraded)).rejects.toThrow("Unavailable engine");
  expect(input.host.textContent).toBe("Previous figure");
  const fallback = await prepareSession({ ...input, allowDegrade: true }, degraded);
  fallback.commit(input.host, input.layer);
  fallback.activate?.();
  expect(input.onDegrade).toHaveBeenCalledWith("Unavailable engine");
  fallback.dispose();
});
it("refuses a candidate that degrades after applying the latest reader values", async () => {
  const input = options(),
    prepared = await prepareSession({ ...input, allowDegrade: false });
  const original = prepared.session.scene.instance;
  Object.defineProperty(original, "degradation", {
    get: () => ({ rung: "table", reasons: ["Invalid retained geometry"] }),
  });
  expect(() => {
    prepared.commit(input.host, input.layer);
  }).toThrow("Invalid retained geometry");
  expect(input.host.textContent).toBe("Previous figure");
  prepared.dispose();
});

it("removes an aborted offscreen container immediately and disposes a late candidate", async () => {
  const input = options(),
    controller = new AbortController();
  let resolve: (value: Awaited<ReturnType<typeof openSession>>) => void = () => {};
  const session = await openSession(input),
    dispose = vi.spyOn(session, "dispose");
  const pending = prepareSession(
    { ...input, signal: controller.signal },
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  expect(document.body.children).toHaveLength(3);
  controller.abort();
  expect(document.body.children).toHaveLength(2);
  resolve(session);
  await expect(pending).rejects.toThrow();
  expect(dispose).toHaveBeenCalledOnce();
});
