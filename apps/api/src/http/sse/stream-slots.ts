/** Caps concurrent open streams per learner (guardrails.rateLimit.streamsPerUser). O(1) per operation. */
export interface StreamSlots {
  /** Returns a release function, or undefined when the learner is at the limit. */
  acquire(userId: string): (() => void) | undefined;
}

export function createStreamSlots(limit: number): StreamSlots {
  const open = new Map<string, number>();
  return {
    acquire: (userId) => {
      const current = open.get(userId) ?? 0;
      if (current >= limit) return undefined;
      open.set(userId, current + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const left = (open.get(userId) ?? 1) - 1;
        if (left <= 0) open.delete(userId);
        else open.set(userId, left);
      };
    },
  };
}
