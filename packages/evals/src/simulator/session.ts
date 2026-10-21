import type { SessionEvent } from "@aporia/core/generated";
import type { TurnResult } from "@aporia/tutor";
import type { Goal } from "./goals";
import type { SimEnv } from "./harness";
import { nextLearnerTurn } from "./learner";
import type { Persona } from "./persona";
import { createRandom } from "./prng";
import type { LearnerAct } from "./phrases";

/** One tutor turn as the graders see it. */
export interface TurnRecord {
  /** Zero-based turn index within the session. */
  readonly index: number;
  readonly act: LearnerAct;
  readonly learner: string;
  readonly status: string;
  readonly move: string;
  /** The learner-facing text: the tutor's deltas, in order. */
  readonly say: string;
  readonly momentRefs: readonly string[];
  readonly calls: number;
  readonly degraded: boolean;
}

export interface SessionRun {
  readonly persona: Persona;
  readonly goal: Goal;
  readonly turns: readonly TurnRecord[];
  /** Ids of every moment the session created; a figure reference must name one of them. */
  readonly momentIds: ReadonlySet<string>;
}

const deltasOf = (
  events: readonly SessionEvent[],
): Extract<SessionEvent, { event: "tutor.delta" }>["data"][] =>
  events.flatMap((event) => (event.event === "tutor.delta" ? [event.data] : []));

/** The tutor speaks one sentence per delta; the sentences read as one text, separated by spaces. */
const speechOf = (deltas: readonly { readonly text: string }[]): string =>
  deltas
    .map((delta) => delta.text.trim())
    .filter((text) => text.length > 0)
    .join(" ");

function recordOf({
  index,
  act,
  learner,
  result,
  events,
}: {
  readonly index: number;
  readonly act: LearnerAct;
  readonly learner: string;
  readonly result: TurnResult;
  readonly events: readonly SessionEvent[];
}): TurnRecord {
  const deltas = deltasOf(events);
  return {
    index,
    act,
    learner,
    status: result.status,
    move: "move" in result ? result.move : "none",
    say: speechOf(deltas),
    momentRefs: deltas.flatMap((delta) => (delta.momentRef === undefined ? [] : [delta.momentRef])),
    calls: result.calls,
    degraded: "degraded" in result ? result.degraded : false,
  };
}

/** Runs one persona's session: the learner speaks, the tutor answers, for `turns` turns. */
export async function runSession({
  persona,
  goal,
  turns,
  env,
}: {
  readonly persona: Persona;
  readonly goal: Goal;
  readonly turns: number;
  readonly env: SimEnv;
}): Promise<SessionRun> {
  const harness = env.open(persona);
  const random = createRandom(persona.seed);
  const records: TurnRecord[] = [];
  const history: LearnerAct[] = [];
  for (let index = 0; index < turns; index += 1) {
    const next = nextLearnerTurn({
      persona,
      goal,
      turn: index,
      lastTutorText: records.at(-1)?.say,
      history,
      random,
    });
    history.push(next.act);
    env.cue({ act: next.act, lang: persona.language, text: next.text, turn: index });
    const { result, events } = await harness.turn(next.text, index);
    records.push(recordOf({ index, act: next.act, learner: next.text, result, events }));
  }
  return {
    persona,
    goal,
    turns: records,
    momentIds: new Set(harness.moments.all.map((moment) => moment.id)),
  };
}
