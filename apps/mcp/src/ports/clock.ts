// Time source, injected so reviews and timestamps are testable.
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
