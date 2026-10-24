import { expect, it } from "vitest";
import { createProject } from "./project.js";
import { modeProgress, progressLines } from "./progress.js";
import { applyRecord, type RecordEntry } from "./record.js";
import type { Mode, ProjectFile } from "./types.js";

const AT = "2026-10-21T12:00:00.000Z";

const start = (mode: Mode): ProjectFile =>
  createProject({ slug: "p", goal: "g", mode, locale: "en" }, AT);

const record = (p: ProjectFile, entries: RecordEntry[]): ProjectFile =>
  applyRecord(p, entries, AT).project;

const node = (
  kind: RecordEntry["kind"],
  text: string,
  extra: Partial<RecordEntry> = {},
): RecordEntry => ({
  kind,
  text,
  provenance: "person",
  ...extra,
});

it("learn: concepts with status, evidence types and open misconceptions", () => {
  expect(modeProgress(start("learn"), "learn")).toBe("no concept recorded yet");
  const p = record(start("learn"), [
    node("concept", "closures", {
      status: "explained",
      assistance: "unknown",
      quote: "It retains the enclosing value after the call returns",
    }),
    node("evidence", "used it", { concept: "closures", evidenceType: "solve" }),
    node("concept", "scope", { status: "seen" }),
    node("misconception", "scope is global", { concept: "scope" }),
  ]);
  expect(modeProgress(p, "learn")).toBe(
    "2 concept(s): 'closures' explained (solve), 'scope' seen (no evidence yet); 1 open misconception(s)",
  );
});

it("discover: questions, hypotheses formulated, tested and refuted", () => {
  let p = record(start("discover"), [
    node("question", "does density cause it?"),
    node("hypothesis", "density"),
    node("hypothesis", "income"),
    node("hypothesis", "weather"),
  ]);
  p = record(p, [
    node("evidence", "data", { concept: "density", evidenceType: "interpret", links: ["n2"] }),
    node("hypothesis", "income", { status: "refuted", supersedes: "n3" }),
  ]);
  expect(modeProgress(p, "discover")).toBe(
    "1 question(s); 3 hypothesis(es) formulated, 2 tested, 1 refuted",
  );
});

it("create: the intention kept and decisions with the person's reasons", () => {
  expect(modeProgress(start("create"), "create")).toContain("intention is not recorded yet");
  const p = record(start("create"), [
    node("decision", "for my sister", { status: "intention", quote: "it is for my sister" }),
    node("decision", "first person", { quote: "more intimate" }),
    node("decision", "short"),
  ]);
  expect(modeProgress(p, "create")).toBe(
    'intention kept: "it is for my sister"; 2 decision(s), 1 with the person\'s reason in their words',
  );
});

it("build: requirements met and unmet, alternatives and decisions", () => {
  const p = record(start("build"), [
    node("requirement", "holds 20 kg", { status: "met" }),
    node("requirement", "fits 80 cm", { status: "unmet" }),
    node("requirement", "costs under 50"),
    node("decision", "pine", { status: "alternative" }),
    node("decision", "oak", { status: "alternative" }),
    node("decision", "use oak"),
  ]);
  expect(modeProgress(p, "build")).toBe(
    "3 requirement(s): 1 met, 1 unmet, 1 not checked yet; 2 alternative(s) compared; 1 decision(s)",
  );
});

it("diagnose: symptoms explained, causes ruled out and the fix", () => {
  expect(modeProgress(start("diagnose"), "diagnose")).toContain("no fix decided yet");
  const p = record(start("diagnose"), [
    node("symptom", "leaves wilt"),
    node("symptom", "wet soil", { status: "explained" }),
    node("hypothesis", "too little water", { status: "refuted" }),
    node("hypothesis", "root rot", { status: "supported" }),
    node("hypothesis", "pests"),
    node("decision", "repot in dry soil", { quote: "la cambio de maceta" }),
  ]);
  expect(modeProgress(p, "diagnose")).toBe(
    '2 symptom(s), 1 explained; 1 cause(s) ruled out, 1 supported, 1 still open; fix decided: "la cambio de maceta"',
  );
});

it("counts shared kinds for the mode they were recorded in, one line per mode used", () => {
  let p = record(start("diagnose"), [node("hypothesis", "cache")]);
  p = record(p, [node("mode", "gap in caching", { mode: "learn", quote: "what is a cache?" })]);
  p = record(p, [node("hypothesis", "a cache keeps copies")]);
  expect(modeProgress(p, "diagnose")).toContain("1 still open");
  expect(progressLines(p).map((line) => line.split(":")[0])).toEqual([
    "- diagnosing",
    "- learning",
  ]);
});
