import { createApp } from "../app.js";
import type { AppEnv } from "../http/env.js";
import { createMemoryPorts } from "../adapters/memory/index.js";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { noopTracer } from "../adapters/system/noop-tracer.js";
import type { Clock, IdGenerator, Ports } from "../ports/runtime.js";
import type { Hono } from "hono";

export interface FakeClock extends Clock {
  advance(ms: number): void;
}

export const CLOCK_START = "2026-10-19T10:00:00.000Z";

export function createFakeClock(start: string = CLOCK_START): FakeClock {
  let current = Date.parse(start);
  return {
    now: () => new Date(current),
    advance: (ms) => {
      current += ms;
    },
  };
}

/** Valid RFC 9562 v4 UUIDs in sequence: 00000000-0000-4000-8000-000000000001, ... */
export function createSequentialIds(): IdGenerator {
  let counter = 0;
  return {
    next: () => {
      counter += 1;
      return `00000000-0000-4000-8000-${counter.toString(16).padStart(12, "0")}`;
    },
  };
}

export interface TestAppOptions {
  readonly heartbeatMs?: number | undefined;
}

export interface TestHarness {
  readonly app: Hono<AppEnv>;
  readonly clock: FakeClock;
  readonly ports: Ports;
}

export function createTestApp(options: TestAppOptions = {}): TestHarness {
  const clock = createFakeClock();
  const ports: Ports = { ...createMemoryPorts(), clock, ids: createSequentialIds() };
  const app = createApp({
    ports,
    logger: silentLogger,
    tracer: noopTracer,
    heartbeatMs: options.heartbeatMs,
  });
  return { app, clock, ports };
}
