import { describe, expect, it } from "vitest";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import { streamPipeline } from "../stream-pipeline.js";
import { makeContext } from "../testing.js";
import { guardedEmitter } from "../wrap/emitter.js";
import { guardedRuntime, type RuntimeAdapter } from "../wrap/runtime.js";
import { answerLeakStreamGuard } from "../stream/answer-leak.js";
import { parseGuardrailsConfig } from "../config/schema.js";
import type { ExpectedAnswer } from "../types.js";

type Ev = { t: "text"; s: string } | { t: "tool" } | { t: "done" } | { t: "blocked"; why: string };
interface Req { text: string; expected?: ExpectedAnswer }

const adapter: RuntimeAdapter<Req, Ev> = {
  context: (r) => makeContext(r.expected ? { moment: { state: "awaiting_prediction", expected: r.expected } } : {}),
  textOf: (e) => (e.t === "text" ? e.s : undefined),
  withText: (_e, s) => ({ t: "text", s }),
  textEvent: (s) => ({ t: "text", s }),
  isTerminal: (e) => e.t === "done",
  blocked: (_r, res) => [{ t: "blocked", why: res.reasons.join(",") }],
};

const runtime = (events: Ev[]) => {
  const state = { closed: false, seen: [] as string[] };
  return {
    state,
    stream: async function* (req: Req) {
      state.seen.push(req.text);
      try {
        for (const e of events) yield await Promise.resolve(e);
      } finally {
        state.closed = true;
      }
    },
  };
};
const collect = async (it: AsyncIterable<Ev>) => {
  const out: Ev[] = [];
  for await (const e of it) out.push(e);
  return out;
};
const texts = (evs: Ev[]) => evs.flatMap((e) => (e.t === "text" ? [e.s] : [])).join("");

describe("guardedRuntime", () => {
  const pre = defineGuard<Req>("IN-02", (r) => (r.text === "bad" ? block(r, { reasons: ["bad"] }) : pass({ ...r, text: r.text + "!" })));

  it("blocks before calling the model", async () => {
    const rt = runtime([{ t: "done" }]);
    const out = await collect(guardedRuntime(rt, adapter, { pre }).stream({ text: "bad" }));
    expect(out).toEqual([{ t: "blocked", why: "bad" }]);
    expect(rt.state.seen).toEqual([]);
  });

  it("passes the rewritten request through and forwards non-text events", async () => {
    const rt = runtime([{ t: "tool" }, { t: "text", s: "hello" }, { t: "done" }]);
    const out = await collect(guardedRuntime(rt, adapter, { pre, stream: streamPipeline([]) }).stream({ text: "ok" }));
    expect(rt.state.seen).toEqual(["ok!"]);
    expect(texts(out)).toBe("hello");
    expect(out.at(-1)).toEqual({ t: "done" });
  });

  it("stops the stream and closes the model when the leak guard blocks", async () => {
    const stream = streamPipeline([answerLeakStreamGuard(parseGuardrailsConfig({}))]);
    const rt = runtime([
      { t: "text", s: "I think the answer is " },
      { t: "text", s: "it goes up." },
      { t: "text", s: " and more text" },
      { t: "done" },
    ]);
    const req: Req = { text: "q", expected: { kind: "direction", value: "up" } };
    const out = await collect(guardedRuntime(rt, adapter, { stream }).stream(req));
    expect(out.at(-1)?.t).toBe("blocked");
    expect(texts(out)).not.toMatch(/goes up/);
    expect(rt.state.closed).toBe(true);
  });

  it("works without any guard", async () => {
    const out = await collect(guardedRuntime(runtime([{ t: "text", s: "a" }, { t: "done" }]), adapter).stream({ text: "x" }));
    expect(texts(out)).toBe("a");
  });
});

describe("guardedEmitter", () => {
  type E = { type: string; v: number };
  const guard = defineGuard<E>("OUT-03", (e) => (e.v < 0 ? block(e, { reasons: ["neg"] }) : pass({ ...e, v: e.v + 1 })));
  const make = (onBlock?: (e: E) => E | undefined) => {
    const sent: E[] = [];
    const em = guardedEmitter<E>({ emit: (e) => void sent.push(e) }, {
      typeOf: (e) => e.type,
      byType: { patch: guard },
      context: () => makeContext(),
      ...(onBlock ? { onBlock } : {}),
    });
    return { sent, em };
  };

  it("emits the guarded value, passes unlisted types, drops or replaces blocked", async () => {
    const a = make();
    await a.em.emit({ type: "patch", v: 1 });
    await a.em.emit({ type: "other", v: -5 });
    await a.em.emit({ type: "patch", v: -1 });
    expect(a.sent).toEqual([{ type: "patch", v: 2 }, { type: "other", v: -5 }]);
    const b = make(() => ({ type: "error", v: 0 }));
    await b.em.emit({ type: "patch", v: -1 });
    expect(b.sent).toEqual([{ type: "error", v: 0 }]);
  });
});
