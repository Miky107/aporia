export interface RingBuffer<T> {
  push(item: T): void;
  /** Oldest item first. Returns a copy. */
  toArray(): readonly T[];
}

/** Bounded FIFO: once full, pushing drops the oldest item. */
export function createRingBuffer<T>(capacity: number): RingBuffer<T> {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError(`Ring buffer capacity must be a positive integer, got ${String(capacity)}`);
  }
  const items: T[] = [];
  return {
    push: (item) => {
      items.push(item);
      if (items.length > capacity) items.shift();
    },
    toArray: () => [...items],
  };
}
