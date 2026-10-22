import { axes, param, question, readout, slider, type IdeaCase } from "./common.js";
export const PLOTS: IdeaCase[] = [
  {
    id: "integral",
    title: "Integrar: llenar el área con rectángulos",
    source: "idea/about.md",
    representation: "graph",
    after: { n: 20 },
    spec: {
      model: {
        kind: "function",
        expr: "sqrt(x)",
        domain: [0, 4],
        params: { n: param(3, 2, 24, 1) },
        checks: [],
      },
      primitives: [
        axes([0, 4], [0, 2.3], "x", "Altura"),
        { type: "curve", id: "curve", of: "model", on: "ax" },
        {
          type: "area",
          id: "area",
          under: "curve",
          on: "ax",
          interval: [0, 4],
          method: "left",
          n: "$n",
          revealAfter: "prediction",
        },
        readout("sum", "Área aproximada", "area.value"),
      ],
      interaction: [slider("n", "Cantidad de rectángulos")],
      question: question("¿Cómo cambiará el hueco al usar más rectángulos?"),
    },
  },
  {
    id: "ode",
    title: "18.03: amortiguamiento y oscilación",
    source: "idea/3-cases.md",
    representation: "graph",
    after: { damping: 0.7 },
    spec: {
      model: {
        kind: "function",
        expr: "exp(-$damping*x)*cos(3*x)",
        domain: [0, 8],
        params: { damping: param(0.1, 0, 0.8) },
        checks: [],
      },
      primitives: [
        axes([0, 8], [-1.2, 1.2], "Tiempo", "Desplazamiento"),
        { type: "curve", id: "motion", of: "model", on: "ax" },
        {
          type: "point",
          id: "probe",
          at: { x: 2, y: "exp(-$damping*2)*cos(6)" },
          on: "ax",
          label: "t = 2",
        },
      ],
      interaction: [slider("damping", "Amortiguamiento")],
      question: question("¿Qué cambia en la envolvente cuando aumenta el amortiguamiento?"),
    },
  },
  {
    id: "photonics",
    title: "Fotónica: dos ramas y un hueco",
    source: "idea/about.md",
    representation: "graph",
    after: { gap: 0.8 },
    spec: {
      model: {
        kind: "function",
        expr: "2+sqrt($gap^2+sin(x)^2)",
        domain: [-3.14, 3.14],
        params: { gap: param(0.2, 0.1, 0.9) },
        checks: [],
      },
      primitives: [
        axes([-3.14, 3.14], [0.4, 3.6], "k (modelo)", "Frecuencia (u.a.)"),
        { type: "curve", id: "upper", of: "model", on: "ax" },
        { type: "curve", id: "lower", of: "2-sqrt($gap^2+sin(x)^2)", on: "ax", tone: "tension" },
        readout("gap-read", "Separación en k=0", "2*$gap"),
      ],
      interaction: [slider("gap", "Separación ilustrativa")],
      question: question(
        "¿Dónde se separan las ramas? Este modelo ilustra un hueco; no reproduce resultados del paper.",
      ),
    },
  },
  {
    id: "neurips",
    title: "NeurIPS: sensibilidad de una cola",
    source: "idea/time.md",
    representation: "graph",
    after: { service: 1.8 },
    spec: {
      model: {
        kind: "function",
        expr: "1/($service-x)",
        domain: [0, 0.9],
        params: { service: param(1.2, 1, 2) },
        checks: [],
      },
      primitives: [
        axes([0, 0.9], [0, 11], "Tasa de llegada", "Espera (modelo)"),
        { type: "curve", id: "queue", of: "model", on: "ax" },
      ],
      interaction: [slider("service", "Tasa de servicio")],
      question: question(
        "¿Qué ocurre cerca de la capacidad? Es un modelo de cola ilustrativo, no un benchmark.",
      ),
    },
  },
];
