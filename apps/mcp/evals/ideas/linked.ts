import { readFileSync } from "node:fs";
import { model, param, question, slider, type IdeaCase } from "./common.js";

const sandbox = (id: string, fallback: string, readouts: unknown[]) => ({
  type: "sandbox",
  id,
  aspect: 0.65,
  libs: [],
  code: readFileSync(new URL(`./${id}.sandbox.txt`, import.meta.url), "utf8"),
  fallback,
  readouts,
});

/** Authored compositions, with conversational stages intentionally absent from controls. */
export const LINKED: IdeaCase[] = [
  {
    id: "ring-experiment",
    title: "Fotónica: dispositivo y transmisión",
    source: "idea/about.md",
    representation: "sandbox",
    after: { power: 7.5, gap: 200, stage: 2 },
    states: {
      ambient: { power: 0, gap: 260, stage: 0 },
      critical: { power: 0, gap: 200, stage: 1 },
      heated: { power: 7.5, gap: 200, stage: 2 },
      energy: { power: 7.5, gap: 200, stage: 3 },
    },
    spec: {
      model: model({
        power: param(0, 0, 10, 0.1),
        gap: param(260, 120, 300, 1),
        stage: { init: 0 },
      }),
      primitives: [
        sandbox("ring-experiment", "Un anillo óptico conectado a su espectro de transmisión.", [
          { key: "resonance", label: "Resonancia", unit: "nm" },
          { key: "extinction", label: "Extinción", unit: "dB" },
        ]),
      ],
      interaction: [
        slider("power", "Potencia del calentador (mW)"),
        slider("gap", "Separación (nm)"),
      ],
      question: question("¿Hacia dónde se moverá la resonancia al aumentar la potencia?"),
    },
  },
  {
    id: "mlir-transform",
    title: "MLIR: del programa a los tiles",
    source: "idea/client.md",
    representation: "sandbox",
    after: { stage: 3, tile: 1, i: 64, j: 32 },
    states: {
      payload: { stage: 1 },
      match: { stage: 2 },
      tiled: { stage: 3 },
      consumed: { stage: 4 },
    },
    spec: {
      model: model({
        stage: { init: 1 },
        tile: param(1, 0, 2, 1),
        i: param(0, 0, 127, 1),
        j: param(0, 0, 127, 1),
      }),
      primitives: [
        sandbox(
          "mlir-transform",
          "Programa, transformación y espacio de iteración conectados. Código ilustrativo generado; no ejecuta MLIR.",
          [{ key: "tiles", label: "Tiles" }],
        ),
      ],
      interaction: [
        {
          kind: "drag",
          capture: "mlir-transform",
          sets: "j",
          setsY: "i",
          label: "Seleccionar tile",
        },
        {
          kind: "select",
          sets: "tile",
          label: "Tamaño del tile",
          values: ["16 × 16", "32 × 32", "64 × 64"],
          visibleAt: { param: "stage", values: [3, 4] },
        },
      ],
      question: question("Con tiles de 64 × 64, ¿cuántas iteraciones hace cada bucle?"),
    },
  },
];
