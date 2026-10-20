import type { SessionEvent } from "@aporia/core/generated";

/** Bounded window of the most recent events of one session. Push and lookup are O(1) / O(k). */
export interface EventRing {
  push(event: SessionEvent): void;
  /** Smallest `seq` still held, or undefined when empty. */
  firstSeq(): number | undefined;
  /** Events with `seq > afterSeq`, oldest first, at most `limit`. Only valid when `covers(afterSeq)`. */
  after(afterSeq: number, limit: number): readonly SessionEvent[];
  /** True when nothing between `afterSeq` and the first held event can be missing (seqs are gap-free per session). */
  covers(afterSeq: number): boolean;
}

export function createEventRing(capacity: number): EventRing {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError(`ring capacity must be a positive integer, got ${String(capacity)}`);
  const slots: (SessionEvent | undefined)[] = new Array<SessionEvent | undefined>(capacity).fill(undefined);
  let count = 0;
  let head = 0;
  const at = (offset: number): SessionEvent | undefined => slots[(head + offset) % capacity];
  const first = (): number | undefined => at(0)?.data.seq;
  return {
    push: (event) => {
      slots[(head + count) % capacity] = event;
      if (count < capacity) count += 1;
      else head = (head + 1) % capacity;
    },
    firstSeq: first,
    covers: (afterSeq) => {
      const oldest = first();
      return oldest !== undefined && afterSeq + 1 >= oldest;
    },
    after: (afterSeq, limit) => {
      const oldest = first();
      if (oldest === undefined) return [];
      const out: SessionEvent[] = [];
      for (let offset = Math.max(0, afterSeq + 1 - oldest); offset < count && out.length < limit; offset += 1) {
        const event = at(offset);
        if (event !== undefined) out.push(event);
      }
      return out;
    },
  };
}
