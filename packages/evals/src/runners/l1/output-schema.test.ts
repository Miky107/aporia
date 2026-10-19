import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { loadOutputSchema } from "./output-schema";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "output-schema-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadOutputSchema", () => {
  it("resolves the interpret.utterance output schema from the real contracts", async () => {
    const schema = await loadOutputSchema(CONTRACTS_DIR, "interpret.utterance");
    expect(schema["type"]).toBe("object");
    expect(schema["properties"]).toBeDefined();
  });

  it("resolves $ref relative to the prompt folder", async () => {
    await mkdir(join(dir, "prompts"));
    await mkdir(join(dir, "schemas"));
    await writeFile(join(dir, "prompts", "demo.yaml"), "outputSchema: { $ref: ../schemas/out.yaml }\n");
    await writeFile(join(dir, "schemas", "out.yaml"), "type: object\nrequired: [a]\n");
    expect(await loadOutputSchema(dir, "demo")).toEqual({ type: "object", required: ["a"] });
  });

  it("rejects a prompt without an outputSchema reference", async () => {
    await mkdir(join(dir, "prompts"));
    await writeFile(join(dir, "prompts", "demo.yaml"), "id: demo\n");
    await expect(loadOutputSchema(dir, "demo")).rejects.toThrow(/Invalid contract file/);
  });

  it("rejects a task with no prompt file", async () => {
    await expect(loadOutputSchema(dir, "missing")).rejects.toThrow();
  });
});
