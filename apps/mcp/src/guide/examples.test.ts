// Every spec the guide shows must pass the gate aporia_show applies (normalization, then displayProblems), so the guide
// can never again show an example the server refuses.
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { checkedSpec } from "../scenes/validate.js";
import { GUIDE_EXAMPLES, MINIMAL_SPEC } from "./examples.js";
import { GUIDE_TOPICS, guideTopic } from "./index.js";
import { createPlaybooks } from "./playbooks.js";
import { REPRESENTATIONS } from "./representations.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const deps = { playbooks: createPlaybooks(ROOT), library: loadLibrary(ROOT) };

/** The JSON blocks of a guide text, parsed. */
const jsonBlocks = (text: string): unknown[] =>
  [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1] ?? "null") as unknown);

const sceneTopics = GUIDE_TOPICS.filter(
  (topic) => topic === "scenes" || topic.startsWith("scenes."),
);

beforeAll(async () => {
  await ensureRenderers();
});

describe("guide examples", () => {
  it.each(GUIDE_EXAMPLES.map((e) => [e.representation, e] as const))(
    "%s: the example passes the gate aporia_show uses",
    (_rep, example) => {
      expect(checkedSpec(example.spec).problems).toEqual([]);
    },
  );

  it("passes the minimal spec of the overview as it is", () => {
    expect(checkedSpec(MINIMAL_SPEC).problems).toEqual([]);
  });

  it("gives every representation at least one complete example", () => {
    const covered = new Set(GUIDE_EXAMPLES.map((e) => e.representation));
    expect(REPRESENTATIONS.map((rep) => rep.id).filter((id) => !covered.has(id))).toEqual([]);
  });

  it.each(sceneTopics)(
    "%s: every JSON block in the text is a spec aporia_show accepts",
    (topic) => {
      const blocks = jsonBlocks(guideTopic(topic, deps) ?? "");
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) expect(checkedSpec(block).problems).toEqual([]);
    },
  );
});
