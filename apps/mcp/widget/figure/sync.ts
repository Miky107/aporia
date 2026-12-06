// What the figure tells the outside world, debounced so a drag sends one update: `figure_state` saves the trail (and the
// readouts once revealed), the model context says what the person did and sees, and the live regions
// speak readouts after the value settles instead of on every frame. Nothing here writes in the conversation.
import { TOOL, type FigureStateInput } from "../../src/shared/types.js";
import { debounce, type Debounced, type Timers } from "../shared/debounce.js";
import type { HostPort } from "../shared/host.js";
import { isReadOnly, isRevealed, type FigureModel } from "./state/machine.js";
import { contractReadouts, type ReadoutRow } from "./view/readouts.js";

/** Quiet time before the trail is saved. */
export const PERSIST_MS = 600;
/** Quiet time before the model context is replaced. */
export const CONTEXT_MS = 700;
/** Quiet time before live readouts are announced. */
export const LIVE_MS = 400;

/** The `figure_state` save for a model; undefined when nothing may be saved (no figure, an older version). O(trail). */
export function persistInput(
  model: FigureModel,
  rows: readonly ReadoutRow[],
  params?: Readonly<Record<string, number>>,
): FigureStateInput | undefined {
  const ref = model.ref;
  if (!ref || isReadOnly(model) || model.phase === "error") return undefined;
  return {
    project: ref.project,
    figure: ref.figure,
    version: ref.version,
    ...(model.card === undefined ? {} : { card: model.card }),
    trail: [...model.trail],
    ...(isRevealed(model)
      ? {
          readouts: contractReadouts(rows),
          ...(params
            ? {
                readoutState: {
                  params: { ...params },
                  presentation: model.meta?.presentation,
                  presentationRevision: model.meta?.presentationRevision ?? 0,
                },
              }
            : {}),
        }
      : {}),
  };
}

export interface FigureSync {
  readonly persist: Debounced<[FigureStateInput]>;
  readonly context: Debounced<[]>;
  readonly live: Debounced<[]>;
  /** Saves now and drops what has not been said yet (teardown). */
  close(): void;
}

/** `contextOf` and `speak` are read when the debounce fires, so they always see the latest figure. */
export function figureSync(
  port: HostPort,
  contextOf: () => string,
  speak: () => void,
  timers: Timers,
): FigureSync {
  const persist = debounce(
    (input: FigureStateInput) => {
      void port.callTool(TOOL.figureState, { ...input }).catch(() => undefined);
    },
    PERSIST_MS,
    timers,
  );
  const context = debounce(
    () => {
      const text = contextOf();
      if (text !== "") void port.updateContext(text);
    },
    CONTEXT_MS,
    timers,
  );
  const live = debounce(speak, LIVE_MS, timers);
  return {
    persist,
    context,
    live,
    close: () => {
      persist.flush();
      context.cancel();
      live.cancel();
    },
  };
}
