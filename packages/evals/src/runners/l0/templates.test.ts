import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { DEFAULT_HOLES } from "./holes";
import { loadTemplates } from "./templates";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "templates-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadTemplates", () => {
  it("loads the real templates with defaults for the holes", async () => {
    const templates = await loadTemplates(join(CONTRACTS_DIR, "templates"));
    expect(templates.map((template) => template.id)).toContain("riemann-area");
    for (const template of templates) {
      expect(template.holes).toMatchObject(DEFAULT_HOLES);
    }
  });

  it("uses the first example as hole values over the defaults", async () => {
    await writeFile(
      join(dir, "demo.yaml"),
      "id: demo\nspec: { title: \"{{title}}\" }\nexamples:\n  - { title: hello }\n",
    );
    const [template] = await loadTemplates(dir);
    expect(template?.holes).toEqual({ ...DEFAULT_HOLES, title: "hello" });
    expect(template?.spec).toEqual({ title: "{{title}}" });
  });

  it("falls back to the defaults when a template has no examples", async () => {
    await writeFile(join(dir, "bare.yaml"), "id: bare\nspec: { title: x }\n");
    const [template] = await loadTemplates(dir);
    expect(template?.holes).toEqual({ ...DEFAULT_HOLES });
  });
});
