/** Template holes are written as `{{name}}`; a hole that is the whole string takes the typed value. */
const HOLE_PATTERN = /\{\{(\w+)\}\}/g;
const WHOLE_HOLE_PATTERN = /^\{\{(\w+)\}\}$/;

/** Built-in hole values, used when a template's examples do not provide one. */
export const DEFAULT_HOLES: Readonly<Record<string, unknown>> = {
  expr: "x^2",
  domain: [0, 2],
  yRange: [0, 4],
  checks: [{ at: { x: 1 }, expect: { y: 1 } }],
  xLabel: "x",
  yLabel: "f(x)",
};

/** Names of every hole referenced anywhere inside a value. */
export function collectHoleNames(value: unknown): string[] {
  if (typeof value === "string") {
    return [...value.matchAll(HOLE_PATTERN)].map((match) => match[1] ?? "");
  }
  if (Array.isArray(value)) {
    return value.flatMap((item: unknown) => collectHoleNames(item));
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap((item: unknown) => collectHoleNames(item));
  }
  return [];
}

/** Replaces holes by their values. Unknown holes are left in place so that validation reports them. */
export function fillHoles(value: unknown, holes: Readonly<Record<string, unknown>>): unknown {
  if (typeof value === "string") {
    return fillString(value, holes);
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => fillHoles(item, holes));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillHoles(item, holes)]));
  }
  return value;
}

/** Hole names referenced by the value that have no entry in `holes`. */
export function missingHoles(value: unknown, holes: Readonly<Record<string, unknown>>): string[] {
  return [...new Set(collectHoleNames(value))].filter((name) => !Object.hasOwn(holes, name));
}

function fillString(text: string, holes: Readonly<Record<string, unknown>>): unknown {
  const whole = WHOLE_HOLE_PATTERN.exec(text);
  const wholeName = whole?.[1];
  if (wholeName !== undefined && Object.hasOwn(holes, wholeName)) {
    return holes[wholeName];
  }
  return text.replace(HOLE_PATTERN, (placeholder: string, name: string) =>
    Object.hasOwn(holes, name) ? asText(holes[name]) : placeholder,
  );
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}
