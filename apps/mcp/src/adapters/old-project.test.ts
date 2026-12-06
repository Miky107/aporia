// A project file written before a record field existed loads unchanged, keeps working, and takes the new field.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { applyRecord } from "../domain/record.js";
import { createFsStore } from "./fs-store.js";

const AT = "2026-01-01T00:00:00.000Z";

/** What an earlier version wrote: a prediction and an open misconception, with none of the newer optional fields. */
const OLD_PROJECT = {
  schemaVersion: 1,
  slug: "old",
  title: "Old",
  mode: "learn",
  goal: "Ohm's law",
  localization: { locale: "en" },
  createdAt: AT,
  updatedAt: AT,
  nodes: [
    {
      id: "n1",
      kind: "prediction",
      text: "goes up",
      quote: "it goes up",
      provenance: "person",
      concept: "ohm",
      figure: 1,
      createdAt: AT,
    },
  ],
  edges: [],
  concepts: [
    {
      id: "c1",
      key: "ohm",
      title: "Ohm",
      misconceptions: [{ id: "m1", text: "R has no effect", open: true, openedAt: AT }],
      evidence: [],
      events: [{ event: "predicted", at: AT, node: "n1", quote: "it goes up" }],
    },
  ],
  figures: [],
  bridges: [],
  seq: 1,
};

const stored = async () => {
  const dir = await mkdtemp(join(tmpdir(), "aporia-old-"));
  await mkdir(join(dir, "projects/old"), { recursive: true });
  await writeFile(join(dir, "projects/old/project.json"), JSON.stringify(OLD_PROJECT));
  return createFsStore(dir);
};

it("loads an old project unchanged and lets a new prediction carry a confidence", async () => {
  const store = await stored();
  const old = await store.load("old");
  expect(old?.nodes[0]).toEqual(OLD_PROJECT.nodes[0]);
  expect(old?.concepts[0]?.events[0]).toEqual(OLD_PROJECT.concepts[0]?.events[0]);
  if (!old) throw new Error("missing fixture");
  const next = applyRecord(
    old,
    [
      {
        kind: "prediction",
        text: "doubles",
        quote: "I'd say it doubles, pretty sure",
        provenance: "person",
        figure: 1,
        concept: "ohm",
        confidence: "high",
      },
    ],
    AT,
  ).project;
  expect(next.nodes[0]).toEqual(OLD_PROJECT.nodes[0]);
  expect(next.nodes[1]).toMatchObject({ id: "n2", confidence: "high" });
  expect(next.concepts[0]?.misconceptions).toEqual(OLD_PROJECT.concepts[0]?.misconceptions);
});

it("keeps an old project's open misconception beside one a new error kind opens", async () => {
  const old = await (await stored()).load("old");
  if (!old) throw new Error("missing fixture");
  const next = applyRecord(
    old,
    [
      {
        kind: "prediction",
        text: "thinks R has no effect on the slope",
        quote: "the slope stays the same",
        provenance: "person",
        figure: 1,
        concept: "ohm",
        errorKind: "misconception",
      },
    ],
    AT,
  ).project;
  expect(next.nodes[1]).toMatchObject({ errorKind: "misconception" });
  expect(next.concepts[0]?.misconceptions.map((m) => m.id)).toEqual(["m1", "m3"]);
});
