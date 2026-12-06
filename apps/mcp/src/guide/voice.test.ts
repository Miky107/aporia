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

// A hint dressed as encouragement ("Think about…") points at the answer while pretending to ask.
const DISGUISED_HINT =
  /\b(?:think about|think of|consider|remember that|piensa en|piensa que|considera|recuerda que)\b/i;
// The message ends at the question: no hint, example answer or second ask after it.
const endsAtQuestion = (turn: string): boolean => !/\?["”)]*\s+[^\s"”)]/.test(turn);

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

// The worked "Chat:" lines are the words the assistant actually says.
const chatTurns = (): string[] =>
  markdown(root).flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.startsWith("Chat:"))
      .map((line) => line.slice("Chat:".length).trim()),
  );

describe("voice", () => {
  it("finds worked assistant turns to lint", () => {
    expect(assistantTurns().length).toBeGreaterThan(3);
  });
  it.each(assistantTurns())("opens %j without praise or a verdict", (turn) => {
    expect(turn).not.toMatch(PRAISE);
  });
  it.each(chatTurns())("opens the chat turn %j without praise or a verdict", (turn) => {
    expect(turn).not.toMatch(PRAISE);
  });
  it.each([...assistantTurns(), ...chatTurns()])(
    "ends %j at its question, with no disguised hint",
    (turn) => {
      expect(endsAtQuestion(turn)).toBe(true);
      expect(turn).not.toMatch(DISGUISED_HINT);
    },
  );
  it("catches a question followed by more text and a disguised hint", () => {
    expect(endsAtQuestion("What happens next? For example, it doubles.")).toBe(false);
    expect(endsAtQuestion("What happens next?")).toBe(true);
    expect(endsAtQuestion("Which is it: A, or B? ")).toBe(true);
    expect("Think about the slope.").toMatch(DISGUISED_HINT);
    expect("Considera la pendiente.").toMatch(DISGUISED_HINT);
    expect("Recuerda que la pendiente sube.").toMatch(DISGUISED_HINT);
  });
  it("tells the assistant to stop after the question and ban disguised hints", () => {
    const moves = readFileSync(join(root, "shared/moves.md"), "utf8");
    expect(moves).toMatch(/ends at the question/);
    expect(moves).toMatch(/Think about/);
    expect(moves).toMatch(/Piensa en/);
  });
  it("offers one optional challenge move after a correct answer, never after a wrong one or under urgency", () => {
    const moves = readFileSync(join(root, "shared/moves.md"), "utf8");
    const row = moves.split("\n").find((line) => line.startsWith("| devils_advocate"));
    expect(row).toMatch(/correct answer/);
    expect(row).toMatch(/at most once per concept/);
    expect(row).toMatch(/never after a wrong answer/);
    expect(row).toMatch(/direct answer/);
    expect(row).toMatch(/urgency/);
  });
  it("tells the assistant never to open with praise", () => {
    expect(INSTRUCTIONS).toMatch(/Never open with praise/);
  });
  it("requires an evidence id for any claim of understanding", () => {
    const recording = readFileSync(join(root, "shared/recording.md"), "utf8");
    expect(recording).toMatch(/understands or can now do cites the record ids/);
  });
});
