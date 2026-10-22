import { readFileSync } from "node:fs";
import { model, param, question, slider, type IdeaCase } from "./common.js";
const code = readFileSync(new URL("./evidence.sandbox.txt", import.meta.url), "utf8");
const CASES = [
  {
    id: "sql",
    title: "SQL: dónde se consume el tiempo",
    params: { environment: param(0, 0, 1, 1) },
    after: { environment: 1 },
    controls: [
      { kind: "select", sets: "environment", label: "Entorno", values: ["Local", "Producción"] },
    ],
    question: "¿Qué operación explica la mayor parte de la diferencia?",
  },
  {
    id: "film",
    title: "Cine: modificar la tensión del montaje",
    params: { tension: param(0.3, 0, 1) },
    after: { tension: 0.88 },
    controls: [slider("tension", "Tensión del sexto plano")],
    question: "¿Dónde situarías el máximo de tensión?",
  },
  {
    id: "marketing",
    title: "Marketing: clics y compras no son lo mismo",
    params: { sales: param(18, 0, 180, 1) },
    after: { sales: 36 },
    controls: [slider("sales", "Compras de la variante")],
    question: "¿Más clics implican necesariamente una mayor tasa de compra?",
  },
  {
    id: "compiler",
    title: "Compilar: conservar la expresión al cambiar de representación",
    params: { stage: { init: 0 } },
    after: { stage: 3 },
    controls: [],
    question: "¿Qué parte se calcula antes de sumar a?",
  },
];
export const EVIDENCE: IdeaCase[] = CASES.map((c, index) => ({
  id: c.id,
  title: c.title,
  source: "idea/client.md",
  representation: "sandbox",
  after: c.after,
  spec: {
    model: model({ ...c.params, case: { init: index } }),
    primitives: [
      { type: "sandbox", id: "evidence", aspect: 1.3, libs: [], code, fallback: c.title },
    ],
    interaction: c.controls,
    question: question(c.question),
  },
}));
