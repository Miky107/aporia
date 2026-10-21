import type { SessionEvent } from "@aporia/core/generated";
import { ThreadModeChangedPayloadSchema } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { systemClock } from "../adapters/system/clock.js";
import { uuidGenerator } from "../adapters/system/ids.js";
import { createMemoryPersistence } from "../infrastructure/memory/persistence.js";
import { createThreadModeAnnouncer } from "./thread-mode-events.js";
import { createThreadService } from "./thread-service.js";
import { createContextStances } from "./thread-stances.js";

const OWNER = "learner-1";

function setup() {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const published: { sessionId: string; event: SessionEvent }[] = [];
  const modes = createThreadModeAnnouncer({
    sessions: persistence.sessions,
    events: persistence.events,
    publisher: { publish: (sessionId, event) => published.push({ sessionId, event }) },
  });
  const threads = createThreadService({
    threads: persistence.threads,
    logger: silentLogger,
    clock: systemClock,
    stances: createContextStances(persistence.tutor.context),
    modes,
  });
  return { persistence, published, threads };
}

describe("thread mode announcer", () => {
  it("streams a stance the person picks to the thread's latest session, with no turnId", async () => {
    const { persistence, published, threads } = setup();
    const thread = await threads.create({
      ownerId: OWNER,
      goal: "Why does my build fail on CI?",
      lang: "en",
    });
    const session = await persistence.sessions.start(OWNER, thread.id);

    await threads.updateThread(OWNER, thread.id, { mode: "debug" });

    expect(published).toHaveLength(1);
    expect(published[0]?.sessionId).toBe(session.id);
    expect(published[0]?.event).toMatchObject({
      event: "thread.mode_changed",
      data: { mode: "debug", source: "person", previous: "learn" },
    });
    const stored = await persistence.events.after(session.id, -1, 10);
    const data = ThreadModeChangedPayloadSchema.parse(stored.at(-1)?.data);
    expect(data.turnId).toBeUndefined();
  });

  it("says nothing when the stance did not move or no session listens", async () => {
    const { persistence, published, threads } = setup();
    const quiet = await threads.create({ ownerId: OWNER, goal: "Integrals", lang: "en" });
    await threads.updateThread(OWNER, quiet.id, { mode: "studio" });
    expect(published).toHaveLength(0);

    await persistence.sessions.start(OWNER, quiet.id);
    await threads.updateThread(OWNER, quiet.id, { mode: "studio" });
    expect(published).toHaveLength(0);

    await threads.updateThread(OWNER, quiet.id, { mode: "auto" });
    expect(published.map((item) => item.event.data)).toMatchObject([
      { mode: "studio", source: "inferred" },
    ]);
  });
});
