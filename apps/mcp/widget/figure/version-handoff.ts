import { readerContinuityAllowed } from "./reader-continuity.js";
import type { FigureModel } from "./state/machine.js";
import type { FigureSession } from "./session.js";
/** Prepare all native handoffs at publication, after the reader's last possible gesture. */
export function prepareVersionHandoff(input: {
  prior: FigureSession | undefined;
  previous: FigureModel;
  next: FigureModel;
  session: FigureSession;
}): (() => void) | undefined {
  if (
    !input.prior ||
    input.next.meta?.transition !== "animate" ||
    !readerContinuityAllowed(input.previous, input.next)
  )
    return;
  const handoff = input.session.prepareHandoff?.(input.prior);
  handoff?.commit();
  return handoff
    ? () => {
        handoff.activate();
      }
    : undefined;
}
