import type { FigureVersion } from "../domain/types.js";
import type { LiveState } from "../shared/types.js";
import { presentationOf } from "@aporia/scene-runtime";
import { parameterView } from "../shared/presentation-view.js";

import {
  sameQuestion,
  compatibleParam,
  compatibleReference,
  compatibleView,
} from "../shared/scene-continuity.js";
export { sameQuestion, compatibleParam } from "../shared/scene-continuity.js";
const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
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
  const focus = prior.focus?.filter((ref) => compatibleReference(base.spec, spec, ref));
  const raw = object(object(spec)["presentation"])["states"];
  const presentation =
    prior.presentation && Object.hasOwn(object(raw), prior.presentation)
      ? prior.presentation
      : undefined;
  const view = retainedView(prior, base, spec, presentation);
  return {
    rev: prior.rev,
    presentationRevision: prior.presentationRevision ?? 0,
    set,
    ...(focus ? { focus } : {}),
    ...(presentation ? { presentation } : {}),
    view,
  };
}
function retainedView(
  prior: LiveState,
  base: FigureVersion,
  spec: unknown,
  presentation: string | undefined,
) {
  return parameterView(
    compatibleView(prior.view ?? {}, base.spec, spec),
    prior.presentation ?? presentationOf(base.spec)?.initial,
    presentation ?? presentationOf(spec)?.initial,
  );
}

export function compatibleTrail(base: FigureVersion, spec: unknown): FigureVersion["trail"] {
  return sameQuestion(base.spec, spec)
    ? base.trail.filter((t) => compatibleParam(base.spec, spec, t.control))
    : [];
}
