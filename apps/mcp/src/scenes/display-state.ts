// The state an agent asks a figure to be shown in (`aporia_show` set and focus), checked against the spec: only params the
// model declares, inside their range, and never the param the open question's probe varies while the figure is not
// revealed, since showing it moved would give the answer away.

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const field = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);

/** A param the spec's model declares, with its range when it has one. */
export interface ParamDecl {
  readonly name: string;
  readonly min?: number;
  readonly max?: number;
}

const rangeOf = (decl: unknown): Pick<ParamDecl, "min" | "max"> => {
  const range = field(decl, "range");
  if (!Array.isArray(range) || range.length !== 2) return {};
  const [min, max] = range as unknown[];
  return typeof min === "number" && typeof max === "number" ? { min, max } : {};
};

/** The params of the spec's model, by name. O(params). */
export function paramsOf(spec: unknown): ReadonlyMap<string, ParamDecl> {
  const params = field(field(spec, "model"), "params");
  if (!isObject(params)) return new Map();
  return new Map(
    Object.entries(params).map(([name, decl]) => [name, { name, ...rangeOf(decl) }] as const),
  );
}

/** The param the open question's probe varies, when the question has a probe. O(1). */
export function probeParamOf(spec: unknown): string | undefined {
  const param = field(field(field(spec, "question"), "probe"), "param");
  return typeof param === "string" && param !== "" ? param : undefined;
}

const inRange = (decl: ParamDecl, value: number): boolean =>
  (decl.min === undefined || value >= decl.min) && (decl.max === undefined || value <= decl.max);

/** What is wrong with one set value, or undefined when it may be shown. O(1). */
function problemOf(
  decl: ParamDecl | undefined,
  entry: readonly [string, number],
  context: { readonly hidden: string | undefined; readonly known: readonly string[] },
): string | undefined {
  const [name, value] = entry;
  const { hidden, known } = context;
  if (decl === undefined)
    return `set.${name}: the spec's model has no param "${name}"; ${
      known.length === 0
        ? "it declares none, so drop set or add params with a patch"
        : `the params are: ${known.join(", ")}`
    }`;
  if (name === hidden)
    return (
      `set.${name}: "${name}" is the param the open question varies, so showing it moved would give the answer ` +
      "away. Record the person's prediction (aporia_record), reveal, then set it"
    );
  if (!inRange(decl, value))
    return `set.${name}: ${String(value)} is outside the param's range [${String(decl.min)}, ${String(decl.max)}]; set a value inside it`;
  return undefined;
}

/**
 * The problems of showing `set` on a figure of `spec`; empty when every value may be shown. `revealed` is false while the
 * figure's question still waits for its reveal. O(set).
 */
export function setProblems(
  spec: unknown,
  set: Readonly<Record<string, number>>,
  revealed: boolean,
): string[] {
  const params = paramsOf(spec);
  const hidden = revealed ? undefined : probeParamOf(spec);
  return Object.entries(set)
    .map((entry) => problemOf(params.get(entry[0]), entry, { hidden, known: [...params.keys()] }))
    .filter((problem): problem is string => problem !== undefined);
}
