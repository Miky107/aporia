import { type Lang } from "./lang.js";

/** Static text the runtime writes for every render: titles, fallbacks, number words and shared sentences. */
export interface Messages {
  readonly figure: string;
  readonly tableIntro: string;
  readonly yes: string;
  readonly no: string;
  readonly notANumber: string;
  readonly infinity: string;
  readonly negativeInfinity: string;
  readonly unknownKind: string;
  readonly modelSentence: (kind: string, expression: string | undefined) => string;
  readonly drawFailed: string;
  /** What a learner sees instead of a figure that cannot be drawn; the internal reasons never reach them. */
  readonly unavailable: string;
  readonly ofModel: string;
  readonly trend: Readonly<Record<"constant" | "rising" | "falling" | "mixed", string>>;
  readonly none: string;
  readonly value: string;
  readonly drawn: string;
  readonly theFigure: string;
  readonly prediction: (value: string, differs: boolean, delta: string) => string;
  readonly causal: (nodes: number, links: number, negative: number) => string;
  readonly extraSources: (count: number) => string;
  readonly claimsLabel: string;
  readonly delayLabel: string;
  readonly citedNone: string;
  readonly citedSources: (count: number, ids: string) => string;
}

const EN: Messages = {
  figure: "Figure",
  tableIntro: "Table of the model's values. ",
  yes: "yes",
  no: "no",
  notANumber: "undefined",
  infinity: "infinity",
  negativeInfinity: "negative infinity",
  unknownKind: "unknown",
  modelSentence: (kind, expression) =>
    `Model of type ${kind}${expression === undefined ? "" : ` with expression ${expression}`}.`,
  drawFailed: "The figure could not be drawn.",
  unavailable: "This figure is not available right now.",
  ofModel: "of the model",
  trend: {
    constant: "constant",
    rising: "rising",
    falling: "falling",
    mixed: "with ups and downs",
  },
  none: "none",
  value: "value",
  drawn: "drawn",
  theFigure: "the figure",
  prediction: (value, differs, delta) =>
    `your prediction ${value} ${differs ? "differs" : "matches"} (Δ ${delta})`,
  causal: (nodes, links, negative) =>
    `Causal chain with ${String(nodes)} nodes and ${String(links)} links; ${String(negative)} with a negative sign`,
  extraSources: (count) => `+${String(count)} more sources`,
  claimsLabel: "claims",
  delayLabel: "delay",
  citedNone: "Cited sources: none",
  citedSources: (count, ids) => `Cited sources: ${String(count)} (${ids})`,
};

const ES: Messages = {
  figure: "Figura",
  tableIntro: "Tabla de valores del modelo. ",
  yes: "sí",
  no: "no",
  notANumber: "indefinido",
  infinity: "infinito",
  negativeInfinity: "menos infinito",
  unknownKind: "desconocido",
  modelSentence: (kind, expression) =>
    `Modelo de tipo ${kind}${expression === undefined ? "" : ` con expresión ${expression}`}.`,
  drawFailed: "No se pudo dibujar la figura.",
  unavailable: "Esta figura no está disponible por ahora.",
  ofModel: "del modelo",
  trend: {
    constant: "constante",
    rising: "creciente",
    falling: "decreciente",
    mixed: "con subidas y bajadas",
  },
  none: "ninguno",
  value: "valor",
  drawn: "dibujada",
  theFigure: "la figura",
  prediction: (value, differs, delta) =>
    `tu predicción ${value} ${differs ? "difiere" : "coincide"} (Δ ${delta})`,
  causal: (nodes, links, negative) =>
    `Cadena causal con ${String(nodes)} nodos y ${String(links)} vínculos; ${String(negative)} de signo negativo`,
  extraSources: (count) => `+${String(count)} fuentes más`,
  claimsLabel: "afirma",
  delayLabel: "retardo",
  citedNone: "Fuentes citadas: ninguna",
  citedSources: (count, ids) => `Fuentes citadas: ${String(count)} (${ids})`,
};

export const MESSAGES: Readonly<Record<Lang, Messages>> = { en: EN, es: ES };

/** The static texts of a language. O(1). */
export const messagesOf = (lang: Lang): Messages => MESSAGES[lang];
