import type { ExpectedAnswer, MomentState, StreamGuardState } from "@aporia/guardrails";
import { deltaEvent, draft } from "../stream/map-event.js";
import type { SceneOutcome } from "../scene/types.js";
import { resolveMarkers, type FigureRef } from "../text/fig-markers.js";
import { isFigureQuestion, referencesFigure } from "../text/figure-refs.js";
import { verdictMatcher } from "../text/lexicon.js";
import { isQuestionSentence, ungroundedAsks, type Grounding } from "../text/grounding.js";
import { standaloneContext } from "../text/output-guard.js";
import { sentenceGateGuard, sentencesOf } from "../text/sentence-guard.js";
import { markerOf, type GatedSentence } from "../text/sentence-gate.js";
import type { TurnRun } from "./turn-run.js";

export interface SpeakerOptions {
  readonly lang: string;
  /** Read lazily: the scene branch starts while the reply is still streaming. Awaited (bounded) only for a `[[fig]]` marker. */
  readonly scene?: () => Promise<SceneOutcome> | undefined;
  readonly anchor?: FigureRef | undefined;
  readonly momentState: MomentState;
  readonly expected?: ExpectedAnswer | undefined;
  readonly maxSentences?: number;
  /** The planner's declared grounding, read lazily as the plan streams in. Absent on paths without a plan. */
  readonly grounding?: () => Grounding | undefined;
}

export type SayResult = "spoken" | "empty" | "blocked";

const GUARD_ID = /(?:IN|OUT|TL)-\d{2}/;
const TERMINAL = /[.!?…]["'”»)\]]*$/;
/** Characters of the previous sentences kept so a leak that straddles a sentence boundary is still seen. */
const TAIL_CHARS = 80;

/** Resolves with `undefined` when `ms` elapse first (virtual or real clock, whichever the turn was given). */
async function within<T>(run: TurnRun, work: Promise<T>, ms: number): Promise<T | undefined> {
  const stop = new AbortController();
  const timer = run.deps.clock
    .sleep(ms, AbortSignal.any([stop.signal, run.controller.signal]))
    .then(() => undefined);
  const out = await Promise.race([work, timer]);
  stop.abort();
  return out;
}

function figuresOf(outcome: SceneOutcome | undefined, anchor: FigureRef | undefined): FigureRef[] {
  const created =
    outcome?.kind === "new" && outcome.moment.figNumber !== undefined
      ? [{ figNumber: outcome.moment.figNumber, momentId: outcome.moment.id }]
      : [];
  return [...created, ...(anchor ? [anchor] : [])];
}

/**
 * Speaks a reply as it streams (R-07 §5). Each closed sentence goes through the sentence gate (a guardrails StreamGuard:
 * verdict lexicon, cut after the first question, word cap), `[[fig]]` resolution and the answer-leak guard, and becomes a
 * `tutor.delta` right away. Memory is one sentence plus a short tail; nothing waits for the end of the reply.
 */
export class Speaker {
  private readonly gate: StreamGuardState;
  private readonly sent: Promise<void>[] = [];
  private figures: Promise<readonly FigureRef[]> | undefined;
  private tail = "";
  private halted = false;
  private spoken = 0;
  private unseenFigures = 0;
  private ungrounded = 0;
  /** Sentences offered through the stream; zero means the reply has to be spoken from its final value. */
  offered = 0;

  constructor(
    private readonly run: TurnRun,
    private readonly options: SpeakerOptions,
  ) {
    const guard = sentenceGateGuard({
      verdict: verdictMatcher(options.lang),
      ...(options.maxSentences === undefined ? {} : { maxSentences: options.maxSentences }),
    });
    this.gate = guard.start(
      standaloneContext(() => run.deps.clock.now(), {
        momentState: options.momentState,
        figNumbers: [],
      }),
    );
  }

  get blocked(): boolean {
    return this.halted;
  }

  get delivered(): number {
    return this.spoken;
  }

  /** Sentences dropped because they pointed at a figure that is neither on screen nor created in this turn (ADR-039 §2). */
  get droppedUnseenFigures(): number {
    return this.unseenFigures;
  }

  /** Questions dropped because they rest on a concept that nothing shown or said so far has introduced (grounding). */
  get droppedUngrounded(): number {
    return this.ungrounded;
  }

  /** One closed element of a streamed array: a sentence by contract, so a missing full stop does not merge it with the next. */
  async sentence(text: string): Promise<void> {
    this.offered += 1;
    const closed = text.trim();
    await this.release(this.gate.feed(`${TERMINAL.test(closed) ? closed : `${closed}.`} `).value);
  }

  /** Free text (a whole reply, a clarification): the splitter finds the sentence ends. */
  async text(text: string): Promise<void> {
    this.offered += 1;
    await this.release(this.gate.feed(`${text.trim()} `).value);
  }

  /** Flushes the gate and waits for every emitted delta. */
  async finish(): Promise<SayResult> {
    await this.release(this.gate.end().value);
    await Promise.all(this.sent);
    if (this.halted) return "blocked";
    return this.spoken > 0 ? "spoken" : "empty";
  }

  private get stopped(): boolean {
    return this.halted || this.run.softCut || this.run.controller.signal.aborted;
  }

  private async release(value: string): Promise<void> {
    for (const piece of sentencesOf(value)) await this.speak(piece);
  }

  private async speak(piece: string): Promise<void> {
    if (this.stopped) return;
    const marker = markerOf(piece);
    const gated: GatedSentence = marker ? { text: piece, marker } : { text: piece };
    const pointing = marker !== undefined || referencesFigure(piece, this.options.lang);
    const figures = pointing ? await this.figuresOf() : figuresOf(undefined, this.options.anchor);
    const [resolved] = resolveMarkers([gated], { figures, primary: figures[0] });
    if (!resolved) return;
    if (this.pointsAtMissingFigure(resolved.text, figures)) {
      this.unseenFigures += 1;
      return;
    }
    if (!this.grounded(resolved.text)) return;
    if (!this.admits(resolved.text, figures)) return;
    this.deliver(resolved.text, resolved.momentRef);
  }

  /**
   * A sentence that points at a figure with none on screen. When the plan promised a figure and it was omitted, any such
   * sentence is dropped; with no planned figure, only a question that points at one (ADR-039 §2).
   */
  private pointsAtMissingFigure(text: string, figures: readonly FigureRef[]): boolean {
    if (figures.length > 0) return false;
    const { lang } = this.options;
    const planned = this.options.scene?.() !== undefined;
    return planned ? referencesFigure(text, lang) : isFigureQuestion(text, lang);
  }

  /** A question may rest only on what has been shown or said in this turn; any other sentence passes. */
  private grounded(text: string): boolean {
    const grounding = this.options.grounding?.();
    if (!grounding || !isQuestionSentence(text)) return true;
    const learner = this.run.input.utterance.text ?? "";
    if (ungroundedAsks(grounding, this.run.spoken, learner).length === 0) return true;
    this.ungrounded += 1;
    return false;
  }

  private figuresOf(): Promise<readonly FigureRef[]> {
    this.figures ??= (async () => {
      const scene = this.options.scene?.();
      const outcome = scene
        ? await within(this.run, scene, this.run.deps.limits.figMarkerHoldMs)
        : undefined;
      return figuresOf(outcome, this.options.anchor);
    })();
    return this.figures;
  }

  /** Answer-leak guard on the sentence alone, then on its join with the previous tail (only a block counts there). */
  private admits(text: string, figures: readonly FigureRef[]): boolean {
    const { run, options } = this;
    const request = {
      momentState: options.momentState,
      expected: options.expected,
      figNumbers: figures.map((f) => f.figNumber),
    };
    const own = run.deps.guard.check({ ...request, text });
    const joined =
      this.tail === "" || own.verdict === "block"
        ? own
        : run.deps.guard.check({ ...request, text: `${this.tail} ${text}` });
    const verdict = own.verdict === "block" || joined.verdict === "block" ? "block" : own.verdict;
    this.tail = `${this.tail} ${text}`.trim().slice(-TAIL_CHARS);
    if (verdict === "pass") return true;
    const reasons = [...own.reasons, ...joined.reasons];
    const guardId =
      reasons.map((r) => GUARD_ID.exec(r)?.[0]).find((id) => id !== undefined) ?? "OUT-09";
    this.sent.push(run.emit(draft("guard.flagged", run.turnId, { guardId, verdict })));
    this.halted = verdict === "block";
    return !this.halted;
  }

  private deliver(text: string, momentRef: string | undefined): void {
    this.run.spoken.push(text);
    this.run.deltas += 1;
    this.spoken += 1;
    this.sent.push(this.run.emit(deltaEvent(this.run.turnId, text, momentRef)));
  }
}
