// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";
import type { SandboxCtx } from "../../widget/figure/engines/sandbox/runtime.js";

function scene(id: string, initial: Record<string, number>, revealed = true) {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const source = readFileSync(resolve("evals/ideas", `${id}.sandbox.txt`), "utf8");
  const setup = runInNewContext(`(${source.replace("export default", "")})`, {
    matchMedia: () => ({ matches: false }),
  }) as (ctx: SandboxCtx) => void;
  let update: ((params: Readonly<Record<string, number>>) => void) | undefined;
  let reveal: (() => void) | undefined;
  const readings = new Map<string, unknown>();
  const ctx: SandboxCtx = {
    root,
    params: initial,
    revealed,
    size: { width: 760, height: 500 },
    theme: { mode: "light", tokens: {} },
    reducedMotion: true,
    lib: {},
    onParams: (listener) => {
      update = listener;
    },
    onReveal: (listener) => {
      reveal = listener;
    },
    onTheme: () => undefined,
    onResize: () => undefined,
    select: () => undefined,
    setReadout: (key, value) => {
      readings.set(key, value);
    },
    setParam: (key, value) => {
      ctx.params = { ...ctx.params, [key]: value };
      update?.(ctx.params);
    },
  };
  setup(ctx);
  return {
    root,
    readings,
    set: (values: Record<string, number>) => {
      ctx.params = { ...ctx.params, ...values };
      update?.(ctx.params);
    },
    reveal: () => {
      ctx.revealed = true;
      reveal?.();
    },
  };
}

it("reproduces the ring reference operating points without non-finite SVG coordinates", () => {
  const lab = scene("ring-experiment", { power: 0, gap: 260, stage: 0 });
  expect(lab.readings.get("resonance")).toBe(1548);
  expect(lab.readings.get("extinction")).toBeCloseTo(6.69, 1);
  lab.set({ gap: 200 });
  expect(lab.readings.get("extinction")).toBe("∞");
  lab.set({ power: 7.5 });
  expect(lab.readings.get("resonance")).toBeCloseTo(1549.99, 2);
  expect(lab.readings.get("extinction")).toBeCloseTo(10.08, 1);
  for (const power of [0, 5, 10])
    for (const gap of [120, 200, 300]) {
      lab.set({ power, gap });
      expect(lab.root.innerHTML).not.toMatch(/NaN|Infinity/);
    }
});

it("withholds the ring's result until reveal while retaining the grey reference", () => {
  const lab = scene("ring-experiment", { power: 0, gap: 260, stage: 0 }, false);
  expect(lab.readings.size).toBe(0);
  expect(lab.root.querySelectorAll("polyline")).toHaveLength(1);
  lab.reveal();
  expect(lab.root.querySelectorAll("polyline")).toHaveLength(2);
  expect(lab.readings.get("resonance")).toBe(1548);
});

it("changes actual MLIR content and handle status through conversational updates", () => {
  const lab = scene("mlir-transform", { stage: 1, tile: 1, i: 0, j: 0 });
  expect(lab.root.querySelector(".payload")?.textContent).not.toContain("scf.for");
  expect(lab.root.querySelectorAll(".hot")).toHaveLength(0);
  lab.set({ stage: 2 });
  expect(lab.root.querySelector('[data-anchor="script-match"]')?.classList.contains("hot")).toBe(
    true,
  );
  lab.set({ stage: 3 });
  expect(lab.root.querySelector(".payload")?.textContent).toContain("scf.for");
  expect(lab.readings.get("tiles")).toBe(16);
  lab.set({ stage: 4 });
  expect(lab.root.querySelector(".consumed")?.textContent).toContain("%mm");
  expect(lab.root.querySelectorAll(".iteration rect")).toHaveLength(16);
});

it("keeps tile geometry, loop steps and counts synchronized with the selected size", () => {
  const lab = scene("mlir-transform", { stage: 3, tile: 1, i: 64, j: 32 });
  for (const [index, size, count] of [
    [0, 16, 64],
    [1, 32, 16],
    [2, 64, 4],
  ] as const) {
    lab.set({ tile: index, i: 127, j: 127 });
    expect(lab.root.querySelector(".payload")?.textContent).toContain(`step %c${String(size)}`);
    expect(lab.root.querySelectorAll(".iteration rect")).toHaveLength(count);
    expect(lab.readings.get("tiles")).toBe(count);
    expect(lab.root.querySelectorAll('.iteration rect[stroke="#0f9b88"]')).toHaveLength(1);
  }
});

it("lets keyboard selection change the tile without changing the teaching stage", () => {
  const lab = scene("mlir-transform", { stage: 3, tile: 1, i: 64, j: 32 });
  lab.root
    .querySelector("#grid")
    ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expect(lab.root.querySelector(".metrics")?.textContent).toContain("Tile (2, 2)");
  expect(lab.root.querySelector(".payload")?.textContent).toContain("scf.for");
});

it("preserves the horizontal code position when another part of the scene changes", () => {
  const lab = scene("mlir-transform", { stage: 3, tile: 1, i: 64, j: 32 });
  const code = lab.root.querySelector<HTMLElement>(".code");
  if (!code) throw new Error("missing source panel");
  code.scrollLeft = 120;
  lab.set({ j: 96 });
  expect(lab.root.querySelector(".code")?.scrollLeft).toBe(120);
});

it("keeps a pointer selection active while the grid is redrawn during a drag", () => {
  const lab = scene("mlir-transform", { stage: 3, tile: 1, i: 64, j: 32 });
  const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 320,
    bottom: 320,
    width: 320,
    height: 320,
    toJSON: () => ({}),
  });
  lab.root.setPointerCapture = vi.fn();
  const release = vi.fn();
  lab.root.releasePointerCapture = release;
  lab.root.querySelector("#grid")?.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      clientX: 60,
      clientY: 60,
    }),
  );
  expect(lab.root.querySelector(".metrics")?.textContent).toContain("Tile (0, 0)");
  lab.root.dispatchEvent(new MouseEvent("pointermove", { clientX: 280, clientY: 270 }));
  lab.root.dispatchEvent(new MouseEvent("pointerup", { clientX: 280, clientY: 270 }));
  expect(lab.root.querySelector(".metrics")?.textContent).toContain("Tile (3, 3)");
  expect(release).toHaveBeenCalledOnce();
  bounds.mockRestore();
});
