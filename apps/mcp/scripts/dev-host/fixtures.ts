// Fixtures of the dev host: two projects (one in English, one non-English, as data only), their saved figure versions,
// and the fixtures the toolbar offers: 2D, illustration, 3D and sandbox figures, an older version, and one narrated step
// (set and focus). Library specs come from library/, so they never drift from what the server ships.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadLibrary } from "../../src/scenes/library.js";
import type { Localization } from "../../src/shared/types.js";
import { SPANISH_CATALOG } from "../../src/scenes/catalog-es.js";
import { PIPELINE_AT_NODES } from "../../src/scenes/pipeline.fixture.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export type Json = Record<string, unknown>;
export const isRecord = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const EN = "calculus-intuition";
const ES = "palancas";
export const AT = "2026-10-18T10:00:00Z";

/**
 * The lever: an illustration whose arm turns with `angle`, a readout withheld until the prediction, and a tour. The
 * drawing keeps room above the arm, so the load stays in view at the top of the slider's range, and the beam's short
 * end (28 units past the pivot, 12 thick) clears the ground there: 28 × sin 60° + 6 × cos 60° ≈ 27 < 32, the pivot's
 * height above the ground.
 */
const LEVER = {
  version: "2",
  model: {
    kind: "function",
    expr: "x",
    domain: [0, 1],
    params: { angle: { init: 20, range: [0, 60], step: 5 } },
    derived: { rise: "109 * sin($angle * pi / 180)" },
    checks: [{ at: { x: 1 }, expect: { y: 1 } }],
  },
  primitives: [
    {
      type: "illustration",
      id: "lever",
      viewBox: [400, 320],
      caption: "A lever lifting a load. Approximate sketch.",
      showGhost: true,
      parts: [
        {
          id: "ground",
          el: "rect",
          x: 20,
          y: 282,
          width: 360,
          height: 14,
          material: "concrete",
          label: "Ground",
        },
        {
          id: "fulcrum",
          el: "polygon",
          points: [
            [100, 252],
            [78, 282],
            [122, 282],
          ],
          material: "steel",
          label: "Fulcrum",
        },
        {
          id: "arm",
          el: "group",
          ghost: true,
          transform: { rotate: "-$angle", about: [100, 250] },
          children: [
            {
              id: "beam",
              el: "rect",
              x: 72,
              y: 244,
              width: 268,
              height: 12,
              rx: 4,
              material: "wood",
              label: "Beam",
            },
            {
              id: "load",
              el: "rect",
              x: 300,
              y: 212,
              width: 36,
              height: 32,
              rx: 3,
              material: "accent",
              label: "Load",
            },
          ],
        },
      ],
    },
    {
      type: "label-readout",
      id: "rise",
      value: "$rise",
      label: "load rise",
      unit: "cm",
      corner: "top-right",
      precision: 0,
      revealAfter: "prediction",
    },
  ],
  interaction: [
    {
      kind: "slider",
      id: "i-angle",
      label: "Lever angle (degrees)",
      sets: "angle",
      range: [0, 60],
      step: 5,
    },
  ],
  question: {
    text: "If you raise the lever from 20 to 40 degrees, what happens to how high the load rises?",
    expects: { kind: "direction" },
    probe: { readout: "rise", param: "angle", from: 20, to: 40 },
  },
  tour: {
    steps: [
      {
        id: "flat",
        title: "Flat",
        caption: "Flat on the ground, the load has not risen at all.",
        set: { angle: 0 },
        focus: ["lever.beam"],
      },
      {
        id: "half",
        title: "Half way",
        caption: "The arm turns about the fulcrum; the load moves on a circle.",
        set: { angle: 30 },
        focus: ["lever.fulcrum"],
      },
      {
        id: "steep",
        title: "Steep",
        caption: "Near the top, each extra degree lifts the load less.",
        set: { angle: 60 },
        focus: ["lever.load"],
      },
    ],
  },
};

/** Data of the non-English project: its text is what a model would write for the person, not code chrome. */
const LEVER_ES = {
  ...LEVER,
  primitives: [
    { ...LEVER.primitives[0], caption: "Una palanca que levanta una carga. Boceto aproximado." },
    { ...LEVER.primitives[1], label: "subida de la carga" },
  ],
  interaction: [{ ...LEVER.interaction[0], label: "Ángulo de la palanca (grados)" }],
  question: {
    ...LEVER.question,
    text: "Si subes la palanca de 20 a 40 grados, ¿qué pasa con la altura de la carga?",
  },
  tour: {
    steps: [
      {
        ...LEVER.tour.steps[0],
        title: "Plana",
        caption: "En el suelo, la carga todavía no ha subido nada.",
      },
      {
        ...LEVER.tour.steps[1],
        title: "A medio camino",
        caption: "El brazo gira sobre el apoyo; la carga recorre un círculo.",
      },
      {
        ...LEVER.tour.steps[2],
        title: "Empinada",
        caption: "Cerca de arriba, cada grado de más levanta menos la carga.",
      },
    ],
  },
};

/** A pendulum drawn on a canvas in the sandbox, in the theme's ink and accent, still when motion is reduced. */
const PENDULUM_CODE = [
  "export default function setup(ctx) {",
  "  const canvas = document.createElement('canvas');",
  "  ctx.root.append(canvas);",
  "  const g = canvas.getContext('2d');",
  "  let params = ctx.params, size = ctx.size, tokens = ctx.theme.tokens;",
  "  const start = performance.now();",
  "  const period = () => 2 * Math.PI * Math.sqrt(params.length / 9.81);",
  "  function fit() {",
  "    const dpr = window.devicePixelRatio || 1;",
  "    canvas.width = size.width * dpr; canvas.height = size.height * dpr;",
  "    canvas.style.width = size.width + 'px'; canvas.style.height = size.height + 'px';",
  "    g.setTransform(dpr, 0, 0, dpr, 0, 0);",
  "  }",
  "  function draw(now) {",
  "    const ox = size.width / 2, oy = 24, len = (size.height - 72) * params.length / 3;",
  "    const a = ctx.reducedMotion ? 0.35 : 0.35 * Math.cos((2 * Math.PI * (now - start)) / 1000 / period());",
  "    const x = ox + len * Math.sin(a), y = oy + len * Math.cos(a);",
  "    g.clearRect(0, 0, size.width, size.height);",
  "    g.strokeStyle = tokens['--scene-ink']; g.lineWidth = 2;",
  "    g.beginPath(); g.moveTo(ox - 48, oy); g.lineTo(ox + 48, oy); g.moveTo(ox, oy); g.lineTo(x, y); g.stroke();",
  "    g.fillStyle = tokens['--scene-accent']; g.beginPath(); g.arc(x, y, 14, 0, 2 * Math.PI); g.fill();",
  "  }",
  "  function frame(now) { draw(now); if (!ctx.reducedMotion) requestAnimationFrame(frame); }",
  "  const still = () => { if (ctx.reducedMotion) draw(0); };",
  "  const readout = () => ctx.setReadout('period', Math.round(period() * 100) / 100);",
  "  ctx.onParams((next) => { params = next; readout(); still(); });",
  "  ctx.onTheme((theme) => { tokens = theme.tokens; still(); });",
  "  ctx.onResize((next) => { size = next; fit(); still(); });",
  "  fit(); readout(); requestAnimationFrame(frame);",
  "}",
].join("\n");

/** A point riding a parabola: its `at` reads the slider's param, so the view lets the person drag it along. */
const PARABOLA = {
  version: "2",
  model: {
    kind: "function",
    expr: "x^2",
    domain: [-2, 2],
    params: { a: { init: 1, range: [-2, 2], step: 0.1 } },
    derived: { slope: "2 * $a" },
    checks: [{ at: { x: 1 }, expect: { y: 1 } }],
  },
  primitives: [
    { type: "axes", id: "ax", x: { range: [-2, 2], label: "x" }, y: { range: [0, 4], label: "y" } },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "point", id: "p", on: "ax", at: { x: "$a", y: "$a^2" }, label: "P" },
    {
      type: "label-readout",
      id: "slope",
      value: "$slope",
      label: "slope at P",
      corner: "top-left",
    },
  ],
  interaction: [{ kind: "slider", label: "Where P sits", sets: "a", range: [-2, 2], step: 0.1 }],
};

const LIBRARY = loadLibrary(ROOT);
const library = (id: string): Json => {
  const spec = LIBRARY.get(id)?.spec;
  if (!isRecord(spec)) throw new Error(`library/${id}.json is missing`);
  return spec;
};
const primitivesOf = (spec: Json): Json[] =>
  Array.isArray(spec["primitives"]) ? spec["primitives"].filter(isRecord) : [];
const without = (o: Json, key: string): Json =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

const RIEMANN = library("riemann-left");
/** The first version: no sum readout and no question yet, so it opens exploring and points to v2. */
const RIEMANN_V1 = {
  ...without(RIEMANN, "question"),
  primitives: primitivesOf(RIEMANN).filter((p) => p["id"] !== "sum"),
};
const PENDULUM = library("pendulum-sandbox");
const PENDULUM_DRAWN = {
  ...PENDULUM,
  primitives: primitivesOf(PENDULUM).map((p) =>
    p["type"] === "sandbox" ? { ...p, code: PENDULUM_CODE } : p,
  ),
};

export interface FigureEntry {
  readonly project: string;
  readonly figure: number;
  readonly version: number;
  readonly title: string;
  readonly spec: unknown;
  readonly added?: string[];
  readonly newerVersion?: number;
}

export const FIGURES: readonly FigureEntry[] = [
  {
    project: EN,
    figure: 1,
    version: 1,
    title: "Left Riemann sum",
    spec: RIEMANN_V1,
    newerVersion: 2,
  },
  { project: EN, figure: 1, version: 2, title: "Left Riemann sum", spec: RIEMANN, added: ["sum"] },
  { project: EN, figure: 2, version: 1, title: "Lever", spec: LEVER },
  { project: EN, figure: 3, version: 1, title: "Water molecule", spec: library("water-molecule") },
  { project: EN, figure: 4, version: 1, title: "Pendulum", spec: PENDULUM_DRAWN },
  {
    project: EN,
    figure: 5,
    version: 1,
    title: "Document processing pipeline",
    spec: PIPELINE_AT_NODES,
  },
  { project: EN, figure: 6, version: 1, title: "A point on a parabola", spec: PARABOLA },
  { project: ES, figure: 1, version: 1, title: "Palanca", spec: LEVER_ES },
];

/** The language of each project; the Spanish one carries the catalog the server ships for it. */
export const LOCALIZATIONS: Readonly<Record<string, Localization>> = {
  [EN]: { locale: "en-US" },
  [ES]: { locale: "es-MX", messages: { ...SPANISH_CATALOG } },
};

/** One toolbar fixture: a saved figure version, and the state the agent asked for when it narrates a step. */
export interface Fixture {
  readonly label: string;
  readonly project: string;
  readonly figure: number;
  readonly version: number;
  readonly set?: Readonly<Record<string, number>>;
  readonly focus?: readonly string[];
}

export const DEFAULT_FIXTURE: Fixture = {
  label: "2D graph: Riemann sum (v2)",
  project: EN,
  figure: 1,
  version: 2,
};
export const FIXTURES: Readonly<Record<string, Fixture>> = {
  riemann: DEFAULT_FIXTURE,
  "riemann-v1": { label: "2D graph: older version (v1)", project: EN, figure: 1, version: 1 },
  lever: { label: "Illustration: lever", project: EN, figure: 2, version: 1 },
  "lever-step": {
    label: "Illustration: narrated step (set, focus)",
    project: EN,
    figure: 2,
    version: 1,
    set: { angle: 60 },
    focus: ["lever.load"],
  },
  water: { label: "3D: water molecule", project: EN, figure: 3, version: 1 },
  pendulum: { label: "Sandbox: pendulum", project: EN, figure: 4, version: 1 },
  pipeline: {
    label: "Graph: document pipeline (callouts at nodes)",
    project: EN,
    figure: 5,
    version: 1,
  },
  drag: { label: "2D graph: drag a point", project: EN, figure: 6, version: 1 },
  "lever-es": { label: "Illustration: es-MX project", project: ES, figure: 1, version: 1 },
};
