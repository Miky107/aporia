import { isRecord } from "../props/read.js";

/** Spanish sentence describing the model of a scene that cannot be drawn, whatever state the spec is in. */
export function describeModel(spec: unknown): string {
  const model = isRecord(spec) && isRecord(spec["model"]) ? spec["model"] : undefined;
  const kind = typeof model?.["kind"] === "string" ? model["kind"] : "desconocido";
  const expr = typeof model?.["expr"] === "string" ? ` con expresión ${model["expr"]}` : "";
  return `Modelo de tipo ${kind}${expr}.`;
}

export const text = (reasons: readonly string[], spec: unknown): string =>
  `No se pudo dibujar la figura. ${describeModel(spec)} ${reasons.length === 0 ? "" : `Motivo: ${reasons.join("; ")}.`}`.trim();
