import { describe, expect, it } from "vitest";
import { z } from "zod";
import { makeContract } from "./test-fixtures.js";
import type { TaskDefinition } from "./tasks.js";

describe("TaskDefinition", () => {
  it("accepts an object task with pure vars and stream schemas", () => {
    const task: TaskDefinition<{ q: string }, { a: number }> = {
      contract: makeContract(),
      input: z.object({ q: z.string() }),
      output: {
        kind: "object",
        schema: z.object({ a: z.number() }),
        jsonSchema: { type: "object" },
        streamPaths: ["/items/*"],
        streamSchemas: { "/items/*": z.number() },
      },
      vars: (input) => ({ q: input.q, raw: { untrusted: input.q } }),
    };
    expect(task.vars({ q: "x" }, { blocks: [] })).toEqual({ q: "x", raw: { untrusted: "x" } });
    expect(task.input.safeParse({ q: 1 }).success).toBe(false);
    if (task.output.kind === "object") expect(task.output.streamSchemas?.["/items/*"]?.safeParse(1).success).toBe(true);
  });

  it("accepts a text task", () => {
    const out: TaskDefinition<string, string>["output"] = { kind: "text" };
    expect(out.kind).toBe("text");
  });
});
