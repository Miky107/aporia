import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAllRenderers } from "@aporia/scene-runtime";
import { beforeAll, describe, expect, it } from "vitest";
import { representationOf } from "../guide/representations.js";
import { loadLibrary } from "./library.js";
import { validateSpec } from "./validate.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// harvest-timeline is held in library/pending/ until the author supplies real ISO dates for its events.
const IDS = [
  "before-after-table",
  "code-search",
  "pendulum-sandbox",
  "quantity-curve",
  "riemann-left",
  "samples-with-provenance",
  "staged-pipeline",
  "water-molecule",
];
// The control range is deliberate: any character outside ASCII is a failure.
// eslint-disable-next-line no-control-regex
const NON_ASCII = /[^\x00-\x7F]/;

const library = loadLibrary(ROOT);
const libraryFiles = readdirSync(join(ROOT, "library")).filter((name) => name.endsWith(".json"));

describe("library scenes", () => {
  beforeAll(async () => {
    // Renderers load lazily and validateSpec is synchronous, so the whole catalog is loaded first.
    await loadAllRenderers();
  });

  it("ships exactly the English scenes that validate", () => {
    expect([...library.keys()].sort()).toEqual([...IDS].sort());
  });

  it.each([...library.values()])(
    "$id has a title, a known representation and a valid spec",
    (scene) => {
      expect(scene.title.trim()).not.toBe("");
      expect(representationOf(scene.representation)).toBeDefined();
      expect(validateSpec(scene.spec)).toEqual([]);
    },
  );

  it("keeps every library file ASCII-only", () => {
    const offenders = libraryFiles.filter((file) =>
      NON_ASCII.test(readFileSync(join(ROOT, "library", file), "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
