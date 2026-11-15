// A cheap lint over the playbooks' worked examples: an assistant turn never opens with praise or a verdict, and the
// recording guide keeps the rule that a claim of understanding cites the evidence it rests on.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INSTRUCTIONS } from "../server.js";

const root = fileURLToPath(new URL("../../playbooks", import.meta.url));
const PRAISE =
  /^["“]?(?:exactly|exacto|right|correct|correcto|perfect|perfecto|great|genial|good|bien|muy bien|yes|sí|nice|well done|bravo)\b/i;

const markdown = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? markdown(join(dir, entry.name))
      : entry.name.endsWith(".md")
        ? [join(dir, entry.name)]
        : [],
  );

const assistantTurns = (): string[] =>
  markdown(root).flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.startsWith("Assistant:"))
      .map((line) => line.slice("Assistant:".length).trim()),
  );

describe("voice", () => {
  it("finds worked assistant turns to lint", () => {
    expect(assistantTurns().length).toBeGreaterThan(3);
  });
  it.each(assistantTurns())("opens %j without praise or a verdict", (turn) => {
    expect(turn).not.toMatch(PRAISE);
  });
  it("tells the assistant never to open with praise", () => {
    expect(INSTRUCTIONS).toMatch(/Never open with praise/);
  });
  it("requires an evidence id for any claim of understanding", () => {
    const recording = readFileSync(join(root, "shared/recording.md"), "utf8");
    expect(recording).toMatch(/understands or can now do cites the record ids/);
  });
});
