import { describe, expect, it } from "vitest";
import { defineCase } from "./define-case";
import { groupByTask } from "./group";

const make = (id: string, task: string) =>
  defineCase({ id, task, tags: ["t"], input: {}, expect: {}, graders: ["schema"] });

describe("groupByTask", () => {
  it("groups cases by task id in input order", () => {
    const groups = groupByTask([make("a.b/1", "a.b"), make("c/1", "c"), make("a.b/2", "a.b")]);
    expect([...groups.keys()]).toEqual(["a.b", "c"]);
    expect(groups.get("a.b")?.map((evalCase) => evalCase.id)).toEqual(["a.b/1", "a.b/2"]);
  });

  it("rejects duplicate case ids", () => {
    expect(() => groupByTask([make("a.b/1", "a.b"), make("a.b/1", "a.b")])).toThrow("Duplicate eval case id a.b/1");
  });
});
