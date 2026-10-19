import type { JsonRecord, JsonValue } from "../json.js";

/**
 * Mirror of `spec` in contracts/templates/function-curve.yaml.
 * Holes are `{{name}}`: a whole-string hole takes the typed value, a partial hole is interpolated.
 */
export const FUNCTION_CURVE_SPEC_TEMPLATE: JsonValue = {
  version: "1",
  model: { kind: "function", expr: "{{expr}}", domain: "{{domain}}", checks: "{{checks}}" },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: "{{domain}}", label: "{{xLabel}}" },
      y: { range: "{{yRange}}", label: "{{yLabel}}" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "label-readout", id: "fx", value: "f($x0)", label: "f(x₀)", corner: "top-right" },
  ],
  control: { type: "slider", param: "x0", range: "{{domain}}", step: 0.1, label: "x₀" },
  bindings: [{ param: "x0", to: ["fx.value"] }],
};

export type TemplateHoles = Readonly<Record<string, JsonValue>>;

const WHOLE_HOLE = /^\{\{(\w+)\}\}$/u;
const PARTIAL_HOLE = /\{\{(\w+)\}\}/gu;

export function fillTemplate(node: JsonValue, holes: TemplateHoles): JsonValue {
  if (typeof node === "string") return fillText(node, holes);
  if (Array.isArray(node)) return node.map((item) => fillTemplate(item, holes));
  if (node !== null && typeof node === "object") return fillRecord(node, holes);
  return node;
}

function fillRecord(record: JsonRecord, holes: TemplateHoles): JsonRecord {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]): [string, JsonValue] => [key, fillTemplate(value, holes)]),
  );
}

function fillText(text: string, holes: TemplateHoles): JsonValue {
  const whole = WHOLE_HOLE.exec(text);
  if (whole?.[1] !== undefined) return holeValue(whole[1], holes);
  return text.replace(PARTIAL_HOLE, (_match: string, name: string) => asText(holeValue(name, holes)));
}

function holeValue(name: string, holes: TemplateHoles): JsonValue {
  const value = holes[name];
  if (value === undefined) throw new Error(`Template hole "${name}" has no value`);
  return value;
}

function asText(value: JsonValue): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}
