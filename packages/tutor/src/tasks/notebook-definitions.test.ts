import type { AssembledContext, PromptContract } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  notebookSummaryTask,
  retentionInterpretTask,
  retentionQuestionTask,
  retentionReplyTask,
} from "./notebook-definitions.js";

const CONTEXT = { blocks: [] } as unknown as AssembledContext;
const PLACEHOLDER = /\{\{([\w.]+)\}\}/gu;

/** Every `{{name}}` in the prompt's sections: a task that leaves one unbound fails here, not at render time. */
function placeholdersOf(contract: PromptContract): string[] {
  return Object.values(contract.sections)
    .filter((text): text is string => typeof text === "string")
    .flatMap((text) => [...text.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ""));
}

/** The zod schema of an object output; the notebook and retention tasks only build object outputs. */
function objectSchemaOf(output: { readonly kind: string }): z.ZodType {
  if (output.kind !== "object" || !("schema" in output))
    throw new Error("expected an object output");
  return output.schema as z.ZodType;
}

describe("notebook and retention task definitions", () => {
  it.each([
    ["notebook.summary", notebookSummaryTask],
    ["retention.question", retentionQuestionTask],
    ["retention.interpret", retentionInterpretTask],
    ["retention.reply", retentionReplyTask],
  ] as const)("%s binds to its prompt and declares an object output", (id, task) => {
    expect(task.contract.taskId).toBe(id);
    expect(task.output.kind).toBe("object");
    expect(task.output).toMatchObject({ jsonSchema: { type: "object" } });
  });
});

describe("notebookSummaryTask", () => {
  const input = {
    lang: "en",
    previous: null,
    events: [
      { eventId: "e1", role: "learner" as const, text: "I think it goes up" },
      { eventId: "e2", role: "tutor" as const, text: "By how much?" },
    ],
  };

  it("binds every prompt placeholder", () => {
    expect(Object.keys(notebookSummaryTask.vars(input, CONTEXT))).toEqual(
      expect.arrayContaining(placeholdersOf(notebookSummaryTask.contract)),
    );
  });

  it("wraps the new turns as untrusted input, each prefixed with its event id", () => {
    expect(notebookSummaryTask.vars(input, CONTEXT).turns).toEqual({
      untrusted: "[e1] learner: I think it goes up\n[e2] tutor: By how much?",
    });
  });

  it("passes the previous summary as state, and an empty string when there is none", () => {
    expect(notebookSummaryTask.vars(input, CONTEXT).previous).toBe("");
    expect(
      notebookSummaryTask.vars({ ...input, previous: "Earlier summary." }, CONTEXT).previous,
    ).toBe("Earlier summary.");
  });

  it("rejects input with unknown keys", () => {
    expect(notebookSummaryTask.input.safeParse({ ...input, extra: true }).success).toBe(false);
  });

  it("accepts an object output and rejects unknown keys", () => {
    const schema = objectSchemaOf(notebookSummaryTask.output);
    expect(
      schema.safeParse({ text: "The person links the steps to the fit.", eventIds: ["e1"] })
        .success,
    ).toBe(true);
    expect(schema.safeParse({ text: "Summary.", eventIds: [], verdict: "correct" }).success).toBe(
      false,
    );
  });
});

describe("retentionQuestionTask", () => {
  const input = {
    lang: "es",
    moment: { title: "Pendiente de la recta tangente", figNumber: 2 },
    conceptLabel: null,
    learnerWords: [
      "si acerco los dos puntos, la recta se parece más a la tangente",
      "creo que la pendiente cambia",
    ],
  };

  it("binds every prompt placeholder", () => {
    expect(Object.keys(retentionQuestionTask.vars(input, CONTEXT))).toEqual(
      expect.arrayContaining(placeholdersOf(retentionQuestionTask.contract)),
    );
  });

  it("keeps the figure title as state and wraps the learner's words as untrusted input", () => {
    const vars = retentionQuestionTask.vars(input, CONTEXT);
    expect(vars["moment.title"]).toBe("Pendiente de la recta tangente");
    expect(vars.learnerWords).toEqual({ untrusted: input.learnerWords.join("\n") });
  });

  it("uses an empty concept label when none is linked", () => {
    expect(retentionQuestionTask.vars(input, CONTEXT).conceptLabel).toBe("");
    expect(
      retentionQuestionTask.vars({ ...input, conceptLabel: "Derivada" }, CONTEXT).conceptLabel,
    ).toBe("Derivada");
  });

  it("rejects input with unknown keys and accepts an object output", () => {
    expect(retentionQuestionTask.input.safeParse({ ...input, extra: true }).success).toBe(false);
    const schema = objectSchemaOf(retentionQuestionTask.output);
    expect(schema.safeParse({ question: "What changes when the points get closer?" }).success).toBe(
      true,
    );
    expect(schema.safeParse({ question: "What changes?", hint: "x" }).success).toBe(false);
  });
});

describe("retentionInterpretTask", () => {
  const input = {
    lang: "en",
    question: "What happens to the sum with more rectangles?",
    answer: "it gets closer",
  };

  it("binds every prompt placeholder", () => {
    expect(Object.keys(retentionInterpretTask.vars(input, CONTEXT))).toEqual(
      expect.arrayContaining(placeholdersOf(retentionInterpretTask.contract)),
    );
  });

  it("keeps the question as state and wraps the answer as untrusted input", () => {
    const vars = retentionInterpretTask.vars(input, CONTEXT);
    expect(vars.question).toBe(input.question);
    expect(vars.answer).toEqual({ untrusted: "it gets closer" });
  });

  it("accepts an interpretation and rejects an outcome outside the enum", () => {
    const schema = objectSchemaOf(retentionInterpretTask.output);
    const reading = {
      outcome: "partial",
      certainty: "low",
      span: "it gets closer",
      needsClarification: false,
      clarificationHint: null,
    };
    expect(schema.safeParse(reading).success).toBe(true);
    expect(schema.safeParse({ ...reading, outcome: "correct" }).success).toBe(false);
  });
});

describe("retentionReplyTask", () => {
  const input = {
    lang: "en",
    question: "What happens to the sum with more rectangles?",
    answer: "more rectangles, so it gets closer",
    mode: "follow_up" as const,
    clarificationHint: null,
  };

  it("binds every prompt placeholder", () => {
    expect(Object.keys(retentionReplyTask.vars(input, CONTEXT))).toEqual(
      expect.arrayContaining(placeholdersOf(retentionReplyTask.contract)),
    );
  });

  it("passes the mode as state and wraps the answer as untrusted input", () => {
    const vars = retentionReplyTask.vars(input, CONTEXT);
    expect(vars.mode).toBe("follow_up");
    expect(vars.answer).toEqual({ untrusted: "more rectangles, so it gets closer" });
  });

  it("uses an empty clarification when none is given, and the hint when there is one", () => {
    expect(retentionReplyTask.vars(input, CONTEXT).clarificationHint).toBe("");
    const clarify = {
      ...input,
      mode: "clarify" as const,
      clarificationHint: "Do you mean the sum or the area?",
    };
    expect(retentionReplyTask.vars(clarify, CONTEXT).clarificationHint).toBe(
      "Do you mean the sum or the area?",
    );
  });

  it("rejects an unknown mode and accepts a reply", () => {
    expect(retentionReplyTask.input.safeParse({ ...input, mode: "grade" }).success).toBe(false);
    expect(
      objectSchemaOf(retentionReplyTask.output).safeParse({ reply: "Next, look at the heights." })
        .success,
    ).toBe(true);
  });
});
