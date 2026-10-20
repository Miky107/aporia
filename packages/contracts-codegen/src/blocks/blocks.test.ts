import { describe, expect, it } from "vitest";
import type { GeneratorContext } from "../generators/types.js";
import { FIXTURE_CTX } from "../testing/contexts.js";
import { loadBlocks } from "./load.js";

const withBlocks = (blocks: unknown): GeneratorContext => ({ ...FIXTURE_CTX, load: (path) => (path === "prompts/blocks.yaml" ? blocks : FIXTURE_CTX.load(path)) });
const block = (over: Record<string, unknown>): unknown => ({
  charsPerToken: 3,
  keepLastTurns: 2,
  blocks: [{ id: "objective", source: "thread", maxTokens: 10, priority: 1, overflow: "omit", freshness: "turn", tasks: ["demo.task"], ...over }],
});

describe("blocks loader", () => {
  it("accepts the fixture declaration", () => {
    expect(loadBlocks(FIXTURE_CTX).blocks.map((b) => b.id)).toEqual(["objective"]);
  });

  it("rejects unknown tasks, tasks whose context omits the block, bad enums and duplicates", () => {
    expect(() => loadBlocks(withBlocks(block({ tasks: ["ghost"] })))).toThrow(/unknown task "ghost"/);
    expect(() => loadBlocks(withBlocks(block({ id: "other" })))).toThrow(/does not name it/);
    expect(() => loadBlocks(withBlocks(block({ overflow: "wrap" })))).toThrow(/overflow/);
    const twice = block({}) as { blocks: unknown[] };
    twice.blocks.push(twice.blocks[0]);
    expect(() => loadBlocks(withBlocks(twice))).toThrow(/duplicate block/);
  });
});
