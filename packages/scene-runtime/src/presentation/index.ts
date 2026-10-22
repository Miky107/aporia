import { PresentationSchema, type Presentation } from "@aporia/core/generated";
export type { Presentation };
export type PresentationState = Presentation["states"][string];
export type CameraCue = NonNullable<PresentationState["cameras"]>[string];
const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
export function presentationOf(spec: unknown): Presentation | undefined {
  const parsed = PresentationSchema.optional().safeParse(record(spec)["presentation"]);
  return parsed.success ? parsed.data : undefined;
}
export function presentationState(spec: unknown, id?: string): PresentationState | undefined {
  const p = presentationOf(spec),
    key = id ?? p?.initial;
  return p && key && Object.hasOwn(p.states, key) ? p.states[key] : undefined;
}
function containsId(v: unknown, id: string): boolean {
  if (Array.isArray(v)) return list(v).some((value) => containsId(value, id));
  return Object.entries(record(v)).some(
    ([k, value]) => (k === "id" && value === id) || containsId(value, id),
  );
}
export function targetExists(spec: unknown, ref: string): boolean {
  const [root, part] = ref.split(".");
  const primitive = list(record(spec)["primitives"]).find((p) => record(p)["id"] === root);
  return (
    primitive !== undefined &&
    (part === undefined || opaquePart(primitive, part) || containsId(primitive, part))
  );
}
function paramProblems(
  state: PresentationState,
  params: Record<string, unknown>,
  path: string,
): string[] {
  return Object.entries(state.params ?? {}).flatMap(([key, value]) => {
    const decl = params[key],
      range = record(decl)["range"];
    if (decl === undefined || !Number.isFinite(value))
      return [`${path}.params.${key}: unknown or invalid parameter`];
    if (Array.isArray(range) && (value < Number(range[0]) || value > Number(range[1])))
      return [`${path}.params.${key}: outside parameter range`];
    return [];
  });
}
function cameraProblems(spec: unknown, state: PresentationState, path: string): string[] {
  return Object.entries(state.cameras ?? {}).flatMap(([slot, cue]) => {
    const found = list(record(spec)["primitives"]).some(
      (v) => record(v)["id"] === slot && record(v)["type"] === "space3d",
    );
    const unknown = (cue.objects ?? []).filter((ref) => !targetExists(spec, `${slot}.${ref}`));
    return [
      ...(found ? [] : [`${path}.cameras.${slot}: not a space3d primitive`]),
      ...unknown.map((ref) => `${path}.cameras.${slot}: unknown object ${ref}`),
    ];
  });
}
function ownerProblems(spec: unknown, params: Record<string, unknown>): string[] {
  return list(record(spec)["interaction"]).flatMap((i) =>
    [record(i)["sets"], record(i)["setsY"]].flatMap((key) =>
      typeof key === "string" && record(params[key])["owner"] === "agent"
        ? [`interaction: agent-owned parameter ${key} cannot have reader controls`]
        : [],
    ),
  );
}
/** Referential checks supplement the generated contract before publication. */
export function presentationProblems(spec: unknown): string[] {
  const p = presentationOf(spec);
  const params = record(record(record(spec)["model"])["params"]);
  const problems = ownerProblems(spec, params);
  if (!p) return problems;
  if (!Object.hasOwn(p.states, p.initial)) problems.push("presentation.initial: unknown state");
  for (const [id, state] of Object.entries(p.states)) {
    const path = `presentation.states.${id}`;
    problems.push(...paramProblems(state, params, path), ...cameraProblems(spec, state, path));
    problems.push(
      ...(state.focus ?? [])
        .filter((ref) => !targetExists(spec, ref))
        .map((ref) => `${path}.focus: unknown target ${ref}`),
    );
  }
  return problems;
}

function opaquePart(primitive: unknown, part: string): boolean {
  return record(primitive)["type"] === "sandbox" && /^[A-Za-z][\w-]{0,100}$/.test(part);
}
