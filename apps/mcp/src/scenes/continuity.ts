import { targetExists } from "@aporia/scene-runtime";
import type { FigureVersion } from "../domain/types.js";
import type { LiveState } from "../shared/types.js";

const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const params = (spec: unknown) => object(object(object(spec)["model"])["params"]);
export const sameQuestion = (a: unknown, b: unknown): boolean =>
  JSON.stringify(object(a)["question"] ?? null) === JSON.stringify(object(b)["question"] ?? null);
export const compatibleParam = (a: unknown, b: unknown, key: string): boolean =>
  Object.hasOwn(params(b), key) &&
  JSON.stringify(params(a)[key]) === JSON.stringify(params(b)[key]);

/** Carries only state whose definition and target identity still exist. New questions start clean. */
export function compatibleLive(
  prior: LiveState | undefined,
  base: FigureVersion,
  spec: unknown,
): LiveState | undefined {
  if (!prior || !sameQuestion(base.spec, spec)) return undefined;
  const set = Object.fromEntries(
    Object.entries(prior.set ?? {}).filter(([key]) => compatibleParam(base.spec, spec, key)),
  );
  const focus = prior.focus?.filter((ref) => retainedTarget(base.spec, spec, ref));
  const selection = retainedSelection(prior, base.spec, spec);
  const cameras = retainedCameras(prior, base.spec, spec);
  const raw = object(object(spec)["presentation"])["states"];
  const presentation =
    prior.presentation && Object.hasOwn(object(raw), prior.presentation)
      ? prior.presentation
      : undefined;
  return {
    rev: prior.rev,
    set,
    ...(focus ? { focus } : {}),
    ...(presentation ? { presentation } : {}),
    view: { ...(selection ? { selection } : {}), cameras },
  };
}

export function compatibleTrail(base: FigureVersion, spec: unknown): FigureVersion["trail"] {
  return sameQuestion(base.spec, spec)
    ? base.trail.filter((t) => compatibleParam(base.spec, spec, t.control))
    : [];
}

function retainedCameras(prior: LiveState, base: unknown, spec: unknown) {
  return Object.fromEntries(
    Object.entries(prior.view?.cameras ?? {}).filter(([id]) => {
      const old = object(base)["primitives"],
        next = object(spec)["primitives"];
      return (
        Array.isArray(old) &&
        Array.isArray(next) &&
        next.some(
          (p) =>
            object(p)["id"] === id &&
            old.some((q) => object(q)["id"] === id && object(q)["type"] === object(p)["type"]),
        )
      );
    }),
  );
}

function retainedSelection(prior: LiveState, base: unknown, spec: unknown) {
  return prior.view?.selection?.filter((ref) => retainedTarget(base, spec, ref));
}
function primitive(spec: unknown, id: string): Record<string, unknown> {
  const items = object(spec)["primitives"];
  return object(Array.isArray(items) ? items.find((p) => object(p)["id"] === id) : undefined);
}
function retainedTarget(base: unknown, spec: unknown, ref: string): boolean {
  if (!targetExists(spec, ref)) return false;
  const id = ref.split(".")[0] ?? ref;
  const next = primitive(spec, id);
  if (next["type"] !== "sandbox" || ref === id) return true;
  return next["code"] === primitive(base, id)["code"];
}
