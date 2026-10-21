import type { SessionEvent } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { declareAporiaMetrics } from "../adapters/metrics/registry.js";
import { createMemoryMetrics, type MemoryMetrics } from "../adapters/metrics/memory.js";
import type { AppServices } from "../application/services.js";
import type { Session } from "../domain/session/session.js";
import type { Thread } from "../domain/thread/thread.js";
import type { Metrics } from "../ports/metrics.js";
import type { SessionPublisher } from "../ports/session-stream.js";
import { createTestApp } from "../test-support/app.js";
import { createThreadAndSession } from "../test-support/scenario.js";
import { momentCreated } from "../test-support/funnel-events.js";
import { TEST_USER_ID } from "../test-support/tokens.js";
import { composeFunnel } from "./funnel.js";

const T0 = new Date("2026-10-20T10:00:00.000Z");
const OWNER = "owner-7f3a9c";
const THREAD = "thread-91c2de";
const SESSION = "session-44deab";
const STEPS = "aporia_funnel_steps_total";

/** Services whose creators return fixed records: the decorator only reads what they return. */
function stubServices(): AppServices {
  const thread = { id: THREAD, ownerId: OWNER, createdAt: T0 } as Thread;
  const session = {
    id: SESSION,
    ownerId: OWNER,
    threadId: THREAD,
    createdAt: T0,
    endedAt: null,
  } as Session;
  return {
    threads: { create: () => Promise.resolve(thread) },
    sessions: { start: () => Promise.resolve(session) },
  } as unknown as AppServices;
}

/** Wraps a memory backend so every label value passed to an instrument is also kept in `seen`. */
function recordingLabels(inner: MemoryMetrics, seen: string[]): Metrics {
  return {
    contentType: inner.contentType,
    counter: (name, help, labelNames) => {
      const counter = inner.counter(name, help, labelNames);
      return {
        inc: (labels, value) => {
          seen.push(...Object.values(labels));
          counter.inc(labels, value);
        },
      };
    },
    histogram: (name, help, buckets) => {
      const histogram = inner.histogram(name, help, buckets);
      return {
        observe: (value, labels) => {
          seen.push(...Object.values(labels ?? {}));
          histogram.observe(value, labels);
        },
      };
    },
    render: () => inner.render(),
  };
}

describe("composeFunnel", () => {
  it("observes thread creation, session start and session events, and forwards every event", async () => {
    const memory = createMemoryMetrics();
    const forwarded: { sessionId: string; event: SessionEvent }[] = [];
    const forward: SessionPublisher = {
      publish: (sessionId, event) => {
        forwarded.push({ sessionId, event });
      },
    };
    const funnel = composeFunnel({
      forward,
      metrics: declareAporiaMetrics(memory),
      clock: { now: () => T0 },
      logger: silentLogger,
    });

    const services = funnel.decorate(stubServices());
    await services.threads.create({ ownerId: OWNER, goal: "Understand f(x)", lang: undefined });
    await services.sessions.start(OWNER, THREAD);
    funnel.publisher.publish(SESSION, momentCreated(0));

    expect(memory.counterValue(STEPS, { step: "first_goal" })).toBe(1);
    expect(memory.counterValue(STEPS, { step: "first_figure_seen" })).toBe(1);
    expect(forwarded).toEqual([{ sessionId: SESSION, event: momentCreated(0) }]);
  });

  it("counts a learner's first goal through the real composition root, with no learner or thread id in labels", async () => {
    const memory = createMemoryMetrics();
    const seen: string[] = [];
    const { app } = createTestApp({ metrics: recordingLabels(memory, seen) });

    const { threadId } = await createThreadAndSession(app);

    expect(memory.counterValue(STEPS, { step: "first_goal" })).toBe(1);
    expect(seen).not.toContain(TEST_USER_ID);
    expect(seen).not.toContain(threadId);
  });
});
