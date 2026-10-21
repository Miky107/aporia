import { useEffect, useState } from "react";

import { figureProblems } from "../moments/scene/runtime-adapter";
import type { DisplayProblem } from "../moments/scene/runtime-adapter";
import type { FigureState } from "../thread/threadScenes";

/** `checking` while the gate runs, `show` once it passed (or while the figure is still drawing), `omit` otherwise. */
export type FigureGate = "checking" | "show" | "omit";

/** One check per spec object: stepping back and forth through a history never re-runs it. */
const verdicts = new WeakMap<object, Promise<readonly DisplayProblem[]>>();
/** Settled checks, read synchronously so a state already checked never shows the skeleton again. */
const settled = new WeakMap<object, boolean>();

function problemsOf(spec: object): Promise<readonly DisplayProblem[]> {
  const known = verdicts.get(spec);
  if (known) return known;
  const pending = figureProblems(spec).then((problems) => {
    settled.set(spec, problems.length === 0);
    return problems;
  });
  verdicts.set(spec, pending);
  return pending;
}

const reported = new Set<string>();

interface Checked {
  readonly spec: object;
  readonly ok: boolean;
}

/**
 * Structured reason for an omitted figure, once per state: the event, the moment, the problem codes as metric labels
 * and the messages. The learner sees nothing; this is for the logs.
 */
function reportOmitted(key: string, momentId: string, problems: readonly DisplayProblem[]): void {
  if (reported.has(key)) return;
  reported.add(key);
  const codes = [...new Set(problems.map((p) => p.code))];
  console.warn("scene.omitted", { momentId, state: key, codes, problems });
}

/**
 * Whether a figure state may reach the learner. A figure the runtime cannot draw whole and clean (a fallback table, an
 * unbound param or readout, a raw id as a label, text cut off or overlapping) is omitted entirely, as is a figure the
 * server marked unavailable: no notice, no simplified form.
 */
export function useFigureGate(state: FigureState | undefined): FigureGate {
  const spec = state?.figure.status === "ready" ? state.spec : undefined;
  const key = state?.key ?? "";
  const momentId = state?.figure.momentId ?? "";
  const [checked, setChecked] = useState<Checked | undefined>(undefined);

  useEffect(() => {
    if (spec === undefined) return;
    let cancelled = false;
    void problemsOf(spec).then((problems) => {
      if (cancelled) return;
      const ok = problems.length === 0;
      if (!ok) reportOmitted(key, momentId, problems);
      setChecked((previous) =>
        previous?.spec === spec && previous.ok === ok ? previous : { spec, ok },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [spec, key, momentId]);

  return gateOf(state, spec, checked);
}

/** O(1) The gate from the figure's status and the check of its spec, settled now or earlier. */
function gateOf(
  state: FigureState | undefined,
  spec: object | undefined,
  checked: Checked | undefined,
): FigureGate {
  if (state === undefined || state.figure.status === "unavailable") return "omit";
  if (spec === undefined) return "show";
  const ok = checked?.spec === spec ? checked.ok : settled.get(spec);
  if (ok === undefined) return "checking";
  return ok ? "show" : "omit";
}
