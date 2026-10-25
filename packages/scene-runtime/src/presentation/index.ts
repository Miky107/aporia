import { stageReference, stageViewportExists } from "./stage-references.js";
import { parseMotionPlan } from "../motion/index.js";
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
  const [root, ...parts] = ref.split(".");
  const primitive = list(record(spec)["primitives"]).find((p) => record(p)["id"] === root);
  if (primitive === undefined) return false;
  if (parts.length === 0) return true;
  if (record(primitive)["type"] === "stage") return stageReference(primitive, parts);
  return (
    parts.length === 1 &&
    (opaquePart(primitive, parts[0] ?? "") || containsId(primitive, parts[0] ?? ""))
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
    problems.push(
      ...paramProblems(state, params, path),
      ...cameraProblems(spec, state, path),
      ...objectProblems(spec, state, path),
    );
    problems.push(
      ...(state.focus ?? [])
        .filter((ref) => !targetExists(spec, ref))
        .map((ref) => `${path}.focus: unknown target ${ref}`),
    );
  }
  problems.push(...transitionProblems(p));
  return problems;
}

function opaquePart(primitive: unknown, part: string): boolean {
  return record(primitive)["type"] === "sandbox" && /^[A-Za-z][\w-]{0,100}$/.test(part);
}

function objectProblems(spec: unknown, state: PresentationState, path: string): string[] {
  return [
    ...Object.keys(state.objects ?? {})
      .filter((ref) => !targetExists(spec, ref))
      .map((ref) => `${path}.objects: unknown target ${ref}`),
    ...Object.keys(state.stageCameras ?? {})
      .filter((ref) => !stageViewportExists(spec, ref))
      .map((ref) => `${path}.stageCameras: unknown viewport ${ref}`),
  ];
}

function transitionProblems(p: Presentation): string[] {
  const problems: string[] = [];
  for (const transition of p.transitions ?? []) {
    try {
      if (!Object.hasOwn(p.states, transition.from) || !Object.hasOwn(p.states, transition.to))
        throw new Error("unknown transition state");
      parseMotionPlan(transition.clips);
    } catch (error) {
      problems.push(
        `presentation.transitions: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return problems;
}
