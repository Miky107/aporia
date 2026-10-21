import { describe, expect, it } from "vitest";

import { createdEvent, eventFor } from "../../test/events";
import { makeMoment, MOMENT_ID, MOMENT_TWO_ID, SCENE_SPEC, TURN_ID } from "../../test/fixtures";
import type { SessionEvent } from "../session/contracts";
import { reduceThreadEvent } from "./reduceThreadEvent";
import { appendLearnerMessage, EMPTY_THREAD } from "./threadData";
import { cardsOf, figureStates, latestStateOf, openQuestion, threadColumn } from "./threadScenes";
import type { SceneCard } from "./threadScenes";
import type { LearnerInput, ThreadData } from "./threadTypes";

const TURN_TWO = "turn-2";
const TURN_THREE = "turn-3";
const MOMENT_THREE_ID = "7d4c2b1a-0f9e-4d8c-b7a6-5e4d3c2b1a09";
const DONE = { awaiting: "learner", reason: "done", degraded: false } as const;

function build(...events: SessionEvent[]): ThreadData {
  return events.reduce(reduceThreadEvent, EMPTY_THREAD);
}

function play(data: ThreadData, ...events: SessionEvent[]): ThreadData {
  return events.reduce(reduceThreadEvent, data);
}

function say(data: ThreadData, input: Partial<LearnerInput> & { text: string }): ThreadData {
  return appendLearnerMessage(data, { fromMomentId: null, role: "message", ...input });
}

function child(seq: number, id: string, parent: string, turnId: string): SessionEvent {
  const moment = { ...makeMoment(id, seq, `Figura ${String(seq)}`), parentMomentId: parent };
  return eventFor("moment.created", moment, seq, turnId);
}

function cards(data: ThreadData): readonly SceneCard[] {
  return cardsOf(threadColumn(data));
}

/** One figure turn with a question, complete. */
const asked = build(
  eventFor("tutor.delta", { text: "Mira esto. ¿Qué ves?" }, 1),
  createdEvent(2),
  eventFor("turn.completed", DONE, 3),
);

describe("threadColumn: cards", () => {
  it("puts a text-only turn in a talk card and marks it streaming until the turn completes", () => {
    const streaming = build(eventFor("tutor.delta", { text: "Hola" }, 1));
    expect(cards(streaming)[0]).toMatchObject({
      figures: [],
      entries: [{ kind: "say", streaming: true }],
    });
    const done = play(streaming, eventFor("turn.completed", DONE, 2));
    expect(cards(done)[0]?.entries[0]).toMatchObject({
      text: "Hola",
      streaming: false,
      open: false,
    });
  });

  it("keeps the first request as a prompt and shows the thinking indicator after it", () => {
    const blocks = threadColumn(say(EMPTY_THREAD, { text: "Quiero entender integrales" }));
    expect(blocks).toEqual([
      { kind: "prompt", key: "learner-1", text: "Quiero entender integrales" },
      { kind: "thinking", key: "thinking" },
    ]);
  });

  it("shows a streaming figure turn with its narration and no question yet", () => {
    const blocks = threadColumn(
      build(eventFor("tutor.delta", { text: "Mira esto. ¿Qué ves?" }, 1), createdEvent(2)),
    );
    expect(cardsOf(blocks)[0]).toMatchObject({
      key: `card-${TURN_ID}`,
      entries: [{ kind: "say", text: "Mira esto. ¿Qué ves?", question: null, open: false }],
    });
    expect(blocks.some((block) => block.kind === "thinking")).toBe(false);
  });

  it("splits the question once the turn is complete and opens it for the composer", () => {
    const blocks = threadColumn(asked);
    expect(cardsOf(blocks)[0]?.entries).toMatchObject([
      { text: "Mira esto.", question: "¿Qué ves?", open: true },
    ]);
    expect(openQuestion(blocks)).toEqual({ cardKey: `card-${TURN_ID}`, momentId: MOMENT_ID });
  });

  it("falls back to the figure's own question when the narration has none", () => {
    const moment = {
      ...makeMoment(MOMENT_ID, 1, "Figura"),
      spec: {
        ...SCENE_SPEC,
        question: { text: "¿Cuánto suma?", expects: { kind: "value" as const } },
      },
    };
    const data = build(
      eventFor("tutor.delta", { text: "Mira esto." }, 1),
      eventFor("moment.created", moment, 2),
      eventFor("turn.completed", DONE, 3),
    );
    expect(cards(data)[0]?.entries[0]).toMatchObject({
      text: "Mira esto.",
      question: "¿Cuánto suma?",
    });
  });
});

describe("threadColumn: the exchange inside a card", () => {
  it("adds the answer to the card, quiets the question and waits for the tutor", () => {
    const data = say(asked, { text: "Un cuadrado", fromMomentId: MOMENT_ID, role: "answer" });
    const blocks = threadColumn(data);
    expect(cardsOf(blocks)[0]?.entries).toMatchObject([
      { kind: "say", past: true, open: false },
      { kind: "me", text: "Un cuadrado", role: "answer", past: false },
    ]);
    expect(openQuestion(blocks)).toBeNull();
    expect(blocks.at(-1)).toEqual({ kind: "thinking", key: "thinking" });
  });

  it("transforms the card in place when the next figure is the same idea", () => {
    const answered = say(asked, { text: "Un cuadrado", fromMomentId: MOMENT_ID, role: "answer" });
    const data = play(
      answered,
      eventFor("tutor.delta", { text: "Ahora con más. ¿Y ahora?" }, 4, TURN_TWO),
      child(5, MOMENT_TWO_ID, MOMENT_ID, TURN_TWO),
      eventFor("turn.completed", DONE, 6, TURN_TWO),
    );
    const [card, ...rest] = cards(data);
    expect(rest).toEqual([]);
    expect(card?.figures.map((figure) => figure.momentId)).toEqual([MOMENT_ID, MOMENT_TWO_ID]);
    expect(card?.entries.map((entry) => [entry.kind, entry.past])).toEqual([
      ["say", true],
      ["me", true],
      ["say", false],
    ]);
  });

  it("opens a new card for a new idea and quiets the learner's words in the older one", () => {
    const answered = say(asked, { text: "Otra cosa", fromMomentId: null, role: "message" });
    const data = play(
      answered,
      eventFor("tutor.delta", { text: "Otra idea." }, 4, TURN_TWO),
      createdEvent(5, MOMENT_TWO_ID, TURN_TWO),
    );
    const [first, second] = cards(data);
    expect(first).toMatchObject({
      current: false,
      entries: [
        { kind: "say", past: true },
        { kind: "me", past: true },
      ],
    });
    expect(second).toMatchObject({ key: `card-${TURN_TWO}`, current: true, from: null });
    expect(second?.entries).toMatchObject([{ kind: "say", text: "Otra idea." }]);
  });
});

/** Two complete figure turns, each a different idea. */
const twoIdeas = play(
  asked,
  eventFor("tutor.delta", { text: "Otra idea. ¿Cuál?" }, 4, TURN_TWO),
  createdEvent(5, MOMENT_TWO_ID, TURN_TWO),
  eventFor("turn.completed", DONE, 6, TURN_TWO),
);

/** A final patch that moves the first figure to its next version. */
function versionPatch(seq: number, turnId: string): SessionEvent {
  return eventFor(
    "moment.patch",
    {
      momentId: MOMENT_ID,
      patchSeq: 0,
      ops: [{ op: "replace", path: "/version", value: "1" }],
      final: true,
    },
    seq,
    turnId,
  );
}

describe("threadColumn: branches", () => {
  it("opens a linked branch when the learner asks from an older figure", () => {
    const data = say(twoIdeas, { text: "¿Y por la derecha?", fromMomentId: MOMENT_ID });
    const branch = cards(data).at(-1);
    expect(branch).toMatchObject({
      key: "card-learner-3",
      from: { momentId: MOMENT_ID },
      figures: [],
      entries: [],
    });
    expect(branch?.lead).toEqual({
      kind: "me",
      key: "learner-3",
      text: "¿Y por la derecha?",
      role: "message",
      past: false,
    });

    const replied = play(
      data,
      eventFor("tutor.delta", { text: "Por la derecha." }, 7, TURN_THREE),
      child(8, MOMENT_THREE_ID, MOMENT_ID, TURN_THREE),
    );
    const reply = cards(replied).at(-1);
    expect(cards(replied)).toHaveLength(3);
    expect(reply?.figures.map((figure) => figure.momentId)).toEqual([MOMENT_THREE_ID]);
    expect(reply?.lead?.past).toBe(true);
  });

  it("answers a branch in its own card when the new figure names another state of the same idea", () => {
    const fourth = "2a1b0c9d-8e7f-4a6b-9c5d-4e3f2a1b0c9d";
    const fifth = "6f5e4d3c-2b1a-4f0e-9d8c-7b6a5f4e3d2c";
    const restated = play(
      asked,
      eventFor("tutor.delta", { text: "Ahora con más." }, 4, TURN_TWO),
      child(5, MOMENT_TWO_ID, MOMENT_ID, TURN_TWO),
      eventFor("turn.completed", DONE, 6, TURN_TWO),
      eventFor("tutor.delta", { text: "Otra idea." }, 7, TURN_THREE),
      createdEvent(8, fourth, TURN_THREE),
      eventFor("turn.completed", DONE, 9, TURN_THREE),
    );
    const asking = say(restated, { text: "¿Y por la derecha?", fromMomentId: MOMENT_TWO_ID });
    const replied = play(asking, child(10, fifth, MOMENT_ID, "turn-4"));

    expect(cards(replied)).toHaveLength(3);
    expect(cards(replied).at(-1)).toMatchObject({
      from: { momentId: MOMENT_TWO_ID },
      figures: [{ momentId: fifth }],
    });
  });

  it("links the turn back when it transforms a figure of an older card", () => {
    const data = play(
      twoIdeas,
      eventFor("tutor.delta", { text: "Vuelve a la primera." }, 7, TURN_THREE),
      versionPatch(8, TURN_THREE),
    );
    expect(cards(data).at(-1)).toMatchObject({
      key: `card-${TURN_THREE}`,
      from: { momentId: MOMENT_ID },
      figures: [],
    });
  });
});

describe("threadColumn: figure history", () => {
  it("keeps the replaced state when a later turn transforms a figure", () => {
    const data = play(
      asked,
      eventFor("tutor.delta", { text: "Así cambia." }, 4, TURN_TWO),
      eventFor(
        "moment.patch",
        {
          momentId: MOMENT_ID,
          patchSeq: 0,
          ops: [{ op: "replace", path: "/version", value: "1" }],
          final: true,
        },
        5,
        TURN_TWO,
      ),
    );
    const card = cards(data)[0];
    const states = figureStates(card?.figures ?? []);
    expect(states.map((state) => [state.key, state.live])).toEqual([
      [`${MOMENT_ID}:0`, false],
      [`${MOMENT_ID}:1`, true],
    ]);
    expect(states[0]?.spec).toBe(SCENE_SPEC);
    expect(card?.entries.at(-1)).toMatchObject({ kind: "say", text: "Así cambia." });
    expect(latestStateOf(states, MOMENT_ID)).toBe(1);
  });

  it("does not record history for patches that build the figure within its own turn", () => {
    const data = play(
      build(createdEvent(1)),
      eventFor(
        "moment.patch",
        {
          momentId: MOMENT_ID,
          patchSeq: 0,
          ops: [{ op: "replace", path: "/version", value: "1" }],
          final: true,
        },
        2,
      ),
    );
    expect(figureStates(cards(data)[0]?.figures ?? [])).toHaveLength(1);
  });
});
