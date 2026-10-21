import { isRecord, type PlainRecord } from "../guards.js";
import { truncate } from "../text.js";
import type { EntryKind, NotebookEntry, ProjectionState } from "./entry.js";

export const NOTEBOOK_TEXT_MAX = 280;

const MOMENT_PIN = "moment.pin";
const MOMENT_UNPIN = "moment.unpin";
const USER_UTTERANCE = "user.utterance";
const INTERPRETATION = "interpretation.made";

/** An event as the projector reads it. Other fields of a stored event are ignored. */
export interface ProjectableEvent {
  readonly id: string;
  readonly sessionId: string;
  readonly threadId: string | null;
  readonly createdAt: Date;
  readonly type: string;
  readonly payload: PlainRecord;
}

export interface ProjectOptions {
  /** Text of a user.utterance read in an earlier batch, or undefined when it is not known. */
  readonly utteranceText: (utteranceId: string) => string | undefined;
}

interface Draft {
  readonly kind: EntryKind;
  readonly momentId: string | null;
  readonly text: string;
}

interface Work {
  readonly entries: Map<string, NotebookEntry>;
  readonly utterances: Map<string, string>;
  readonly options: ProjectOptions;
}

/**
 * Folds a batch of events into the projection. Pure and idempotent: an entry already recorded for the same event
 * adds nothing, and neither the state nor the events are mutated. Unknown events are skipped but still advance the
 * cursor.
 */
export function project(
  state: ProjectionState,
  events: readonly ProjectableEvent[],
  options: ProjectOptions,
): ProjectionState {
  const entries = new Map(
    state.entries.map((entry): [string, NotebookEntry] => [identityOf(entry), entry]),
  );
  const work: Work = { entries, utterances: new Map(), options };
  let cursor = state.cursor;
  for (const event of events) {
    applyEvent(work, event);
    cursor = event.id;
  }
  return { entries: [...work.entries.values()], cursor };
}

function applyEvent(work: Work, event: ProjectableEvent): void {
  switch (event.type) {
    case MOMENT_PIN:
      addEntry(work, event, {
        kind: "pin",
        momentId: momentIdOf(event.payload),
        text: pinText(event.payload),
      });
      return;
    case MOMENT_UNPIN:
      unpin(work, event);
      return;
    case USER_UTTERANCE:
      rememberUtterance(work, event);
      return;
    case INTERPRETATION:
      applyInterpretation(work, event);
      return;
    default:
      return;
  }
}

function unpin(work: Work, event: ProjectableEvent): void {
  const momentId = momentIdOf(event.payload);
  if (momentId !== null) {
    closeEntries(work, (entry) => entry.kind === "pin" && entry.momentId === momentId, event.id);
  }
}

function rememberUtterance(work: Work, event: ProjectableEvent): void {
  const text = event.payload["text"];
  if (typeof text === "string") {
    work.utterances.set(event.id, text);
  }
}

/** A prediction or justification answers the questions open in the same session; explanations stay pending. */
function applyInterpretation(work: Work, event: ProjectableEvent): void {
  const prediction = recordOrNull(event.payload["prediction"]);
  const justification = recordOrNull(event.payload["justification"]);
  if (prediction !== null || justification !== null) {
    closeEntries(
      work,
      (entry) => entry.kind === "question" && entry.sessionId === event.sessionId,
      event.id,
    );
  }
  const heard = heardText(work, event.payload);
  if (prediction !== null) {
    addEntry(work, event, {
      kind: "prediction",
      momentId: null,
      text: predictionText(prediction, heard),
    });
  }
  if (justification !== null) {
    addEntry(work, event, {
      kind: "justification",
      momentId: null,
      text: justificationText(justification, heard),
    });
  }
  addOpenItems(work, event, heard);
}

/** A question the learner asked, or an explanation they requested. Both stay pending until closed by a prediction or justification. */
function addOpenItems(work: Work, event: ProjectableEvent, heard: string | undefined): void {
  if (event.payload["intent"] === "question") {
    addEntry(work, event, { kind: "question", momentId: null, text: heard ?? "" });
  }
  if (event.payload["request"] === "explanation") {
    addEntry(work, event, { kind: "explanation", momentId: null, text: heard ?? "" });
  }
}

function recordOrNull(value: unknown): PlainRecord | null {
  return isRecord(value) ? value : null;
}

function addEntry(work: Work, event: ProjectableEvent, draft: Draft): void {
  const identity = identityOf({ kind: draft.kind, sourceEventId: event.id });
  if (work.entries.has(identity)) {
    return;
  }
  work.entries.set(identity, {
    kind: draft.kind,
    sourceEventId: event.id,
    sessionId: event.sessionId,
    threadId: event.threadId,
    createdAt: event.createdAt,
    momentId: draft.momentId,
    text: truncate(draft.text, NOTEBOOK_TEXT_MAX),
    closedBy: null,
  });
}

function closeEntries(
  work: Work,
  matches: (entry: NotebookEntry) => boolean,
  eventId: string,
): void {
  for (const [identity, entry] of work.entries) {
    if (entry.closedBy === null && matches(entry)) {
      work.entries.set(identity, { ...entry, closedBy: eventId });
    }
  }
}

function identityOf(entry: Pick<NotebookEntry, "kind" | "sourceEventId">): string {
  return `${entry.kind}|${entry.sourceEventId}`;
}

function momentIdOf(payload: PlainRecord): string | null {
  const momentId = payload["momentId"];
  return typeof momentId === "string" ? momentId : null;
}

function pinText(payload: PlainRecord): string {
  const name = payload["pinnedName"];
  return typeof name === "string" ? name : "";
}

function heardText(work: Work, payload: PlainRecord): string | undefined {
  const utteranceId = payload["utteranceId"];
  if (typeof utteranceId !== "string") {
    return undefined;
  }
  return work.utterances.get(utteranceId) ?? work.options.utteranceText(utteranceId);
}

function predictionText(prediction: PlainRecord, heard: string | undefined): string {
  const span = prediction["span"];
  return typeof span === "string" ? span : (heard ?? "");
}

function justificationText(justification: PlainRecord, heard: string | undefined): string {
  const claims: unknown = justification["claims"];
  const first: unknown = Array.isArray(claims) ? (claims as unknown[])[0] : undefined;
  const claimText = isRecord(first) ? first["text"] : undefined;
  return typeof claimText === "string" ? claimText : (heard ?? "");
}
