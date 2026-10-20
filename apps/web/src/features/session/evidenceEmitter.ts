import type { ControlChange } from "./submitControlChange";

export const EVIDENCE_DEBOUNCE_MS = 400;

export interface EvidenceEmitter {
  /** Queues a change; only the last value per (moment, param) within the delay is sent. */
  readonly emit: (change: ControlChange) => void;
  /** Sends everything pending now. */
  readonly flush: () => void;
}

/** Trailing debounce per (moment, param), so dragging a slider yields one evidence event. */
export function createEvidenceEmitter(
  send: (change: ControlChange) => void,
  delayMs: number = EVIDENCE_DEBOUNCE_MS,
): EvidenceEmitter {
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; change: ControlChange }>();

  const fire = (key: string): void => {
    const entry = pending.get(key);
    if (entry === undefined) {
      return;
    }
    clearTimeout(entry.timer);
    pending.delete(key);
    send(entry.change);
  };

  return {
    emit: (change) => {
      const key = `${change.momentId}\u0000${change.param}`;
      const previous = pending.get(key);
      if (previous !== undefined) {
        clearTimeout(previous.timer);
      }
      pending.set(key, { change, timer: setTimeout(() => { fire(key); }, delayMs) });
    },
    flush: () => {
      [...pending.keys()].forEach(fire);
    },
  };
}
