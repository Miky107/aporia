// guardedEmitter: runs the guard registered for an event's type before the event leaves (e.g. patches, telemetry).
import type { Guard, GuardContext, GuardResult } from "../types.js";

export interface EventEmitter<Ev> {
  emit(event: Ev): void | Promise<void>;
}

export interface GuardedEmitterOptions<Ev> {
  readonly typeOf: (ev: Ev) => string;
  /** One guard (usually a `pipeline`) per event type; unlisted types pass through. */
  readonly byType: Readonly<Record<string, Guard<Ev, Ev>>>;
  readonly context: (ev: Ev) => GuardContext;
  /** Event emitted instead of a blocked one; `undefined` drops it. */
  readonly onBlock?: (ev: Ev, result: GuardResult<Ev>) => Ev | undefined;
}

export function guardedEmitter<Ev>(inner: EventEmitter<Ev>, options: GuardedEmitterOptions<Ev>): EventEmitter<Ev> {
  return {
    async emit(event) {
      const guard = options.byType[options.typeOf(event)];
      if (guard === undefined) return inner.emit(event);
      const r = guard.check(event, options.context(event));
      if (r.verdict !== "block") return inner.emit(r.value);
      const replacement = options.onBlock?.(event, r);
      if (replacement !== undefined) await inner.emit(replacement);
    },
  };
}
