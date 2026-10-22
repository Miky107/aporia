// Fixtures of the dev host: two projects (one in English, one non-English, as data only), their saved figure versions,
// and the fixtures the toolbar offers. Library specs come from library/, so they never drift from what the server ships.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadLibrary } from "../../src/scenes/library.js";
import type { NodeKind, ProjectNodeView, ProjectSnapshot } from "../../src/shared/types.js";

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
  { project: ES, figure: 1, version: 1, title: "Palanca", spec: LEVER_ES },
];

const node = (
  id: string,
  kind: NodeKind,
  text: string,
  extra: Partial<ProjectNodeView> = {},
): ProjectNodeView => ({ id, kind, text, provenance: "person", createdAt: AT, ...extra });

const CALCULUS: ProjectSnapshot = {
  project: EN,
  title: "Why integrals are areas",
  mode: "learn",
  localization: { locale: "en-US" },
  view: "map",
  goal: "Understand why a definite integral is the limit of sums of rectangles, well enough to explain it to a classmate.",
  concepts: [
    {
      id: "c1",
      key: "riemann-sum",
      title: "Riemann sum",
      status: "explained",
      quote: "More rectangles hug the curve tighter.",
      figure: 1,
      dueAt: "2026-10-25T09:00:00Z",
    },
    { id: "c2", key: "left-endpoint", title: "Left endpoint rule", status: "practiced", figure: 1 },
    { id: "c3", key: "increasing", title: "Increasing functions", status: "seen" },
    {
      id: "c4",
      key: "underestimate",
      title: "Left sums underestimate a rising curve",
      status: "practiced",
      quote: "The rectangles sit under the curve when it climbs.",
      dueAt: "2026-10-22T09:00:00Z",
    },
    { id: "c5", key: "limit", title: "Limit of a sum", status: "seen" },
    { id: "c6", key: "integral", title: "Definite integral", status: "consolidated", figure: 1 },
    { id: "c7", key: "torque", title: "Lever and torque", status: "seen", figure: 2 },
    { id: "c8", key: "bond-angle", title: "Bond angle", status: "seen", figure: 3 },
    {
      id: "c9",
      key: "period",
      title: "Pendulum period",
      status: "explained",
      quote: "A longer string swings slower.",
      figure: 4,
    },
  ],
  nodes: [
    node("n1", "question", "Why does the left sum come out low for the square root?"),
    node("n2", "prediction", "Doubling the rectangles makes the sum bigger.", {
      provenance: "person-figure",
      quote: "It goes up",
      figure: 1,
    }),
    node("n3", "hypothesis", "The gap to the true area halves each time the rectangles double.", {
      provenance: "aporia",
      status: "open",
    }),
    node("n4", "evidence", "With 2 rectangles the sum is 3.41; with 4 it is 4.15.", {
      provenance: "computed",
      figure: 1,
    }),
    node("n5", "claim", "For a rising curve, every left sum is below the area.", {
      quote: "they always miss the top corner",
    }),
    node("n6", "source", "Stewart, Calculus, section 5.1: Areas and distances.", {
      provenance: "source",
    }),
    node("n7", "decision", "Use the square root on [0, 4] as the running example.", {
      status: "closed",
    }),
    node("n8", "decision", "Compare with the right sum in the next session?", { status: "open" }),
    node("n9", "assumption", "The function rises on the whole interval.", {
      provenance: "assumed",
    }),
    node("n10", "objection", "A wiggly curve could make a left sum overshoot."),
  ],
  figures: [
    { figure: 1, version: 2, title: "Left Riemann sum", state: "question" },
    { figure: 2, version: 1, title: "Lever", state: "question" },
    { figure: 3, version: 1, title: "Water molecule", state: "exploring" },
    { figure: 4, version: 1, title: "Pendulum", state: "exploring" },
  ],
  nextReview: { concept: "Left sums underestimate a rising curve", dueAt: "2026-10-22T09:00:00Z" },
  coverage: [
    { section: "5.1 Areas and distances", marks: ["introduced", "practiced", "demonstrated"] },
    { section: "5.2 The definite integral", marks: ["introduced"] },
    { section: "5.3 The fundamental theorem", marks: [] },
  ],
};

/** The chrome a person sees, translated by the model; a few rare keys left to the English fallback on purpose. */
const LEVERS: ProjectSnapshot = {
  project: ES,
  title: "Cómo funciona una palanca",
  mode: "discover",
  view: "map",
  localization: {
    locale: "es-MX",
    messages: {
      "widget.commit": "Confirmar",
      "widget.expand": "Ampliar",
      "widget.inline": "Volver al chat",
      "widget.state.question": "Pregunta abierta",
      "widget.up": "sube",
      "widget.down": "baja",
      "widget.same": "se queda igual",
      "widget.openProject": "Abrir proyecto",
      "widget.concepts": "Conceptos",
      "widget.view.map": "Mapa",
      "widget.mode.discover": "Descubriendo",
      "widget.status.seen": "visto",
      "widget.state.predicted": "Predicción confirmada",
      "widget.state.exploring": "Explorando",
      "widget.hint.direction": "Elige qué pasa.",
      "widget.locked": "Se desbloquea al confirmar tu predicción.",
      "widget.lockedReveal": "Se desbloquea al revelar la respuesta.",
      "widget.tour": "Recorrido",
      "widget.play": "Reproducir",
      "widget.pause": "Pausa",
      "widget.prev": "Anterior",
      "widget.next": "Siguiente",
      "widget.stepOf": "Paso {n} de {total}",
      "widget.pip": "Mantener a la vista",
      "widget.map": "Mapa de comprensión",
      "widget.close": "Cerrar",
      "widget.figures": "Figuras del proyecto",
      "widget.versions": "Versiones",
      "widget.status.practiced": "practicado",
      "widget.goal": "Meta",
      "widget.project": "Proyecto",
      "widget.openFigure": "Abrir Fig. {n}",
      "widget.nextReview": "Próximo repaso: {concept}, {date}",
      "widget.openDecisions": "Decisiones abiertas",
      "widget.views": "Vistas del proyecto",
      "widget.view.hypotheses": "Hipótesis",
      "widget.view.claims": "Afirmaciones",
      "widget.view.decisions": "Decisiones",
      "widget.view.objections": "Objeciones",
      "widget.view.coverage": "Cobertura",
      "widget.kind.question": "Preguntas",
      "widget.kind.hypothesis": "Hipótesis",
      "widget.kind.decision": "Decisiones",
      "widget.nodeStatus.open": "abierta",
      "widget.provenance.aporia": "propuesto por Aporia",
      "widget.provenance.person-figure": "tu predicción",
      "widget.yourPrediction": "Tu predicción",
      "widget.committed": "Confirmado: {label}",
      "widget.provenance.person": "tus palabras",
      "widget.status.explained": "lo explicas tú",
      "widget.status.consolidated": "consolidado",
    },
  },
  goal: "Descubrir por qué una palanca larga levanta más peso con menos fuerza.",
  concepts: [
    {
      id: "c1",
      key: "torque",
      title: "Momento de una fuerza",
      status: "seen",
      figure: 1,
      dueAt: "2026-10-24T16:00:00Z",
    },
    {
      id: "c2",
      key: "fulcrum",
      title: "Punto de apoyo",
      status: "practiced",
      quote: "Todo gira alrededor del apoyo.",
    },
  ],
  nodes: [
    node("n1", "question", "¿Por qué cuesta menos levantar la carga con un brazo más largo?"),
    node("n2", "hypothesis", "La fuerza por la distancia se conserva.", {
      provenance: "aporia",
      status: "open",
    }),
    node("n3", "decision", "Medir con una regla de un metro.", { status: "open" }),
  ],
  figures: [{ figure: 1, version: 1, title: "Palanca", state: "question" }],
  nextReview: { concept: "Momento de una fuerza", dueAt: "2026-10-24T16:00:00Z" },
};

export const PROJECTS: Readonly<Record<string, ProjectSnapshot>> = { [EN]: CALCULUS, [ES]: LEVERS };

export interface Fixture {
  readonly label: string;
  readonly view: "figure" | "project";
  readonly project: string;
  readonly figure?: number;
  readonly version?: number;
}

export const DEFAULT_FIXTURE: Fixture = {
  label: "2D graph: Riemann sum (v2)",
  view: "figure",
  project: EN,
  figure: 1,
  version: 2,
};
export const FIXTURES: Readonly<Record<string, Fixture>> = {
  riemann: DEFAULT_FIXTURE,
  "riemann-v1": {
    label: "2D graph: older version (v1)",
    view: "figure",
    project: EN,
    figure: 1,
    version: 1,
  },
  lever: { label: "Illustration: lever", view: "figure", project: EN, figure: 2, version: 1 },
  water: { label: "3D: water molecule", view: "figure", project: EN, figure: 3, version: 1 },
  pendulum: { label: "Sandbox: pendulum", view: "figure", project: EN, figure: 4, version: 1 },
  "lever-es": {
    label: "Illustration: es-MX project",
    view: "figure",
    project: ES,
    figure: 1,
    version: 1,
  },
  project: { label: "Project: calculus", view: "project", project: EN },
  "project-es": { label: "Project: es-MX", view: "project", project: ES },
};
