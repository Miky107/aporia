import { readFileSync } from "node:fs";
import { model, param, question, slider, type IdeaCase } from "./common.js";
const code = (id: string): string =>
  readFileSync(new URL(`./${id}.sandbox.txt`, import.meta.url), "utf8");
export const COMPLEX: IdeaCase[] = [
  {
    id: "attention",
    title: "Atención: vectores, matrices y mezcla",
    source: "idea/about.md",
    representation: "sandbox",
    after: { theta: 100, view: 3 },
    states: {
      word: { view: 0 },
      token: { view: 1 },
      vector: { view: 2 },
      space: { view: 3 },
      weights: { view: 4 },
      matrices: { view: 5 },
    },
    spec: {
      model: model({ theta: param(30, 0, 180, 1), view: { init: 0 } }),
      primitives: [
        {
          type: "sandbox",
          id: "attention-lab",
          aspect: 0.6,
          libs: [],
          code: code("attention"),
          fallback:
            "QK transpuesta produce puntajes; softmax los convierte en pesos para mezclar V.",
          readouts: [{ key: "weight1", label: "Peso de K1" }],
        },
      ],
      interaction: [
        {
          ...slider("theta", "Ángulo de la consulta (grados)"),
          visibleAt: { param: "view", values: [2, 3, 4, 5] },
        },
      ],
      question: question("¿Qué clave recibirá más peso cuando Q gire hacia ella?"),
    },
  },
  {
    id: "programming",
    title: "Programar: seguir y modificar un bucle",
    source: "idea/client.md",
    representation: "sandbox",
    after: { step: 7, first: 8 },
    spec: {
      model: model({ step: param(0, 0, 7, 1), first: param(2, 0, 9, 1) }),
      primitives: [
        {
          type: "sandbox",
          id: "program-lab",
          aspect: 0.8,
          libs: [],
          code: code("programming"),
          fallback:
            "Un bucle suma una lista. La traza muestra value, total y la salida en cada paso.",
          readouts: [{ key: "total", label: "Acumulador" }],
        },
      ],
      interaction: [
        {
          kind: "stepper",
          label: "Paso de ejecución",
          sets: "step",
          values: [0, 1, 2, 3, 4, 5, 6, 7],
        },
        slider("first", "Primer elemento"),
      ],
      question: question("¿Qué contendrá total después de sumar el segundo elemento?"),
    },
  },
  {
    id: "anatomy",
    title: "Anatomía: una rodilla que se articula",
    source: "idea/client.md",
    representation: "sandbox",
    after: { flexion: 65 },
    spec: {
      model: model({ flexion: param(0, 0, 90, 1) }),
      primitives: [
        {
          type: "sandbox",
          id: "knee-lab",
          aspect: 0.6,
          libs: [],
          code: code("anatomy"),
          fallback: "Corte esquemático: fémur fijo, tibia móvil y rótula anterior.",
          readouts: [{ key: "angle", label: "Flexión", unit: "°" }],
        },
      ],
      interaction: [slider("flexion", "Flexión (grados)")],
      question: question("¿Qué hueso se mueve alrededor de la articulación en este esquema?"),
    },
  },
];
