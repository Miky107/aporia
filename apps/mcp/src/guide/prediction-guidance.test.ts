// The authoring guidance keeps what makes a prediction worth asking: the person can answer it from what they know or
// see, and a select's options are bare claims that each stand for one wrong idea.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../playbooks", import.meta.url));
const reference = readFileSync(join(root, "shared/authoring-reference.md"), "utf8");

describe("prediction guidance", () => {
  it("asks only what the person can answer from what they know or see", () => {
    expect(reference).toMatch(/answerable from what the person already knows or can see/);
    expect(reference).toMatch(/never something they could only know by reading the answer/);
  });
  it("writes select options as bare claims, one wrong idea per distractor", () => {
    expect(reference).toMatch(/options are bare claims/);
    expect(reference).toMatch(/no "because/);
    expect(reference).toMatch(/each distractor stands for one specific wrong idea/);
  });
});
