import type { ModelProvider } from "@aporia/model-runtime";
import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { sendJson } from "../../test-support/http.js";
import { createThreadAndSession, postTurn, utteranceBody } from "../../test-support/scenario.js";
import { createScriptedRuntime } from "../../test-support/scripted-runtime.js";
import { openStream, type SseFrame } from "../../test-support/sse.js";

let current: TestApp | undefined;
const closers: (() => void)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) close();
  await current?.root.shutdown();
  current = undefined;
});

const callsOf = (runtime: ReturnType<typeof createScriptedRuntime>): number =>
  runtime.providers.reduce((total, provider) => total + provider.calls, 0);

const settled = (frames: readonly SseFrame[]): boolean =>
  frames.some((frame) => frame.event === "turn.completed" || frame.event === "turn.failed");

/** Posts one utterance and waits until the turn has completed or failed, so every model task it started has run. */
async function runTurn(app: TestApp["app"], as?: string): Promise<readonly SseFrame[]> {
  const { sessionId } = await createThreadAndSession(app, as);
  const stream = await openStream(app, {
    path: `/v1/sessions/${sessionId}/stream`,
    ...(as === undefined ? {} : { as }),
  });
  closers.push(() => {
    stream.close();
  });
  expect((await postTurn(app, sessionId, utteranceBody(1), as)).status).toBeLessThan(300);
  return stream.waitFor(settled, 5000);
}

function bootWithByok() {
  const cloud = createScriptedRuntime();
  const byok = createScriptedRuntime();
  const providers: ReadonlyMap<string, ModelProvider> = new Map(
    byok.providers.map((provider) => [provider.id, provider]),
  );
  current = createTestApp({ runtime: cloud.runtime, providers });
  return { app: current.app, cloud, byok };
}

describe("BYOK routing", () => {
  it("runs a learner's turn on their own key and nobody else's", async () => {
    const { app, cloud, byok } = bootWithByok();
    const stored = await sendJson(app, {
      method: "PUT",
      path: "/v1/settings/providers",
      body: { provider: "openai", apiKey: "sk-openai-own-0001" },
    });
    expect(stored.status).toBe(204);
    const frames = await runTurn(app);
    expect(frames.some((frame) => frame.event === "turn.completed")).toBe(true);
    const used = byok.providers
      .filter((provider) => provider.calls > 0)
      .map((provider) => provider.id);
    expect(used).toEqual(["openai"]);
    expect(callsOf(cloud)).toBe(0);
  });

  it("keeps a learner without a connection on Cloud", async () => {
    const { app, cloud, byok } = bootWithByok();
    await runTurn(app, "learner-2");
    expect(callsOf(cloud)).toBeGreaterThan(0);
    expect(callsOf(byok)).toBe(0);
  });
});
