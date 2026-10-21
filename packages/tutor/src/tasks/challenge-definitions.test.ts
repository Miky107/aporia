import type { AssembledContext, PromptContract } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import {
  challengeInterpretTask,
  challengeNameTask,
  challengeReplyTask,
  challengeWriteTask,
} from "./challenge-definitions.js";

const CONTEXT = { blocks: [] } as unknown as AssembledContext;
const PLACEHOLDER = /\{\{([\w.]+)\}\}/gu;

function placeholdersOf(contract: PromptContract): string[] {
  return Object.values(contract.sections)
    .filter((text): text is string => typeof text === "string")
    .flatMap((text) => [...text.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ""));
}

const writeInput = {
  lang: "en",
  mode: "learn" as const,
  frame: "problem" as const,
  kind: "transfer" as const,
  level: 2,
  support: "independent" as const,
  conceptLabel: "Slope as rate of change",
  original: { title: "Slope of the tangent line", learnerWords: ["the secant gets closer"] },
  previous: [],
  repair: null,
};
const interpretInput = {
  lang: "es",
  frame: "problem" as const,
  problem: "Un depósito pierde agua…",
  lookFor: ["names the rate", "uses units"],
  answer: "unos 3 litros por minuto",
  resultCheck: "not_checked" as const,
  workShown: false,
};
const nameInput = {
  lang: "es",
  goal: "¿Por qué mi función recursiva no termina?",
  moments: ["La pila crece", "Se detiene en n = 0"],
};
const replyInput = {
  lang: "en",
  frame: "problem" as const,
  problem: "A tank drains…",
  answer: "about 3 per minute",
  mode: "follow_up" as const,
  moves: ["note_on_work" as const, "reflect_back" as const],
  lookNext: "uses units",
  clarificationHint: null,
  offerGuided: true,
  resultCheck: "differs" as const,
  focus: "4·3+0·4",
};

describe("challenge task definitions", () => {
  it.each([
    ["challenge.write", challengeWriteTask, writeInput],
    ["challenge.interpret", challengeInterpretTask, interpretInput],
    ["challenge.reply", challengeReplyTask, replyInput],
    ["challenge.name", challengeNameTask, nameInput],
  ] as const)("%s binds to its prompt and every placeholder", (id, task, input) => {
    expect(task.contract.taskId).toBe(id);
    expect(task.output.kind).toBe("object");
    const vars = (task.vars as (i: unknown, c: AssembledContext) => Record<string, unknown>)(
      input,
      CONTEXT,
    );
    expect(Object.keys(vars)).toEqual(expect.arrayContaining(placeholdersOf(task.contract)));
  });

  it("keeps the worked example untrusted and lists no earlier challenges as (none)", () => {
    const vars = challengeWriteTask.vars(writeInput, CONTEXT);
    expect(vars.original).toEqual({
      untrusted: "Slope of the tangent line\nthe secant gets closer",
    });
    expect(vars.previous).toBe("(none)");
    expect(vars.level).toBe("2");
  });

  it("hands a retry the reasons and the rejected problem, the rejected problem as untrusted data", () => {
    const vars = challengeWriteTask.vars(
      {
        ...writeInput,
        repair: { problem: "A tank drains…", reasons: ["novelty.overlap", "leak.value"] },
      },
      CONTEXT,
    );
    expect(vars.repair).toContain("novelty.overlap");
    expect(vars.repair).toContain("leak.value");
    expect(vars.rejected).toEqual({ untrusted: "A tank drains…" });
    expect(challengeWriteTask.vars(writeInput, CONTEXT).repair).toBe("(first draft)");
  });
});

describe("challenge interpret, name and reply variables", () => {
  it("numbers the criteria from zero for the interpretation", () => {
    expect(challengeInterpretTask.vars(interpretInput, CONTEXT).lookFor).toBe(
      "0. names the rate\n1. uses units",
    );
    expect(challengeInterpretTask.vars(interpretInput, CONTEXT).answer).toEqual({
      untrusted: interpretInput.answer,
    });
    expect(challengeNameTask.vars(nameInput, CONTEXT)).toMatchObject({
      moments: "0. La pila crece\n1. Se detiene en n = 0",
      goal: { untrusted: nameInput.goal },
    });
  });

  it("passes allowed moves and the guided offer as state", () => {
    const vars = challengeReplyTask.vars(replyInput, CONTEXT);
    expect(vars.moves).toBe("note_on_work, reflect_back");
    expect(vars.offerGuided).toBe("yes");
  });

  it("passes the checker outcome as state and the step to ask about as untrusted data", () => {
    const reply = challengeReplyTask.vars(replyInput, CONTEXT);
    expect(reply.resultCheck).toBe("differs");
    expect(reply.focus).toEqual({ untrusted: "4·3+0·4" });
    expect(challengeReplyTask.vars({ ...replyInput, focus: null }, CONTEXT).focus).toEqual({
      untrusted: "(none)",
    });
    const interpret = challengeInterpretTask.vars(
      { ...interpretInput, resultCheck: "matches", workShown: true },
      CONTEXT,
    );
    expect(interpret.resultCheck).toBe("matches");
    expect(interpret.workShown).toBe("yes");
  });
});
