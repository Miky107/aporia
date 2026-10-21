import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { displayProblems } from "./display.js";

/** The display-gate scene fixtures (contracts/scenes-fixtures): verified drafts the gate must let through at the web's default canvas. */
const DIR = fileURLToPath(
  new URL("../../../../contracts/scenes-fixtures/compose.scene/", import.meta.url),
);
const GATE = readdirSync(DIR).filter((name) => name.startsWith("gate-") && name.endsWith(".json"));

beforeAll(async () => {
  await loadAllRenderers();
});

describe("display gate over the gate eval fixtures", () => {
  it("has fixtures to check", () => {
    expect(GATE.length).toBeGreaterThan(0);
  });

  it.each(GATE)("%s shows without problems", (name) => {
    const fixture = JSON.parse(readFileSync(`${DIR}${name}`, "utf8")) as { spec: unknown };
    expect(displayProblems(fixture.spec)).toEqual([]);
  });
});
