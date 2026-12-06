// aporia_record: turns what the person said or did into project changes. One handler per entry kind, no branching chains.
import type { ConceptEvent, NodeKind, Provenance } from "../shared/types.js";
import { ATTEMPT_STATUSES, isNonCommittal, isStop, stopped } from "./attempts.js";
import { confirmBridge } from "./bridges.js";
import {
  closingMisconception,
  ensureConcept,
  misconceptionId,
  updateConcept,
  withEvent,
  withEvidence,
  withMisconception,
} from "./concepts.js";
import { linkConcepts } from "./figure-concepts.js";
import { switchMode } from "./modes.js";
import { addNode, link, supersede } from "./nodes.js";
import { conceptKey } from "./slug.js";
import {
  CONCEPT_EVENTS,
  type Assistance,
  type Confidence,
  type ErrorKind,
  type EvidenceType,
  LEAVES_MISCONCEPTION,
  type Mode,
  type ProjectFile,
} from "./types.js";

export type RecordKind = NodeKind | "misconception" | "bridge" | "mode";

export interface RecordEntry {
  readonly kind: RecordKind;
  readonly text: string;
  readonly quote?: string | undefined;
  readonly provenance: Provenance;
  readonly concept?: string | undefined;
  readonly status?: string | undefined;
  readonly evidenceType?: EvidenceType | undefined;
  readonly assistance?: Assistance | undefined;
  readonly limitations?: string | undefined;
  readonly links?: readonly string[] | undefined;
  readonly figure?: number | undefined;
  /** For a prediction: the number the person said, when they said one. */
  readonly value?: number | undefined;
  readonly supersedes?: string | undefined;
  /** For a prediction: how sure the person said they were, when they said it. Evidence on the event, never a level. */
  readonly confidence?: Confidence | undefined;
  /** For a failed prediction or a wrong answer (prediction or evidence): what kind of error it was. */
  readonly errorKind?: ErrorKind | undefined;
  /** For kind mode: the mode the person's intent moved to; text is the reason. */
  readonly mode?: Mode | undefined;
}

/** A prediction on a figure, as the chat brought it: the person's literal quote and, when they gave one, a number. */
export interface FigurePrediction {
  readonly figure: number;
  readonly label: string;
  readonly value?: number;
}

export interface Applied {
  readonly project: ProjectFile;
  readonly created: readonly string[];
  readonly predictions: readonly FigurePrediction[];
}

export class RecordError extends Error {}

type Handler = (project: ProjectFile, entry: RecordEntry, now: string) => Applied;

const need = <T>(value: T | undefined, message: string): T => {
  if (value === undefined) throw new RecordError(message);
  return value;
};

/** The entry fields a node keeps as they came, when the entry has them. */
const STATED_FIELDS = [
  "quote",
  "status",
  "figure",
  "evidenceType",
  "assistance",
  "limitations",
  "confidence",
  "errorKind",
] as const;

const stated = <K extends keyof RecordEntry>(
  entry: RecordEntry,
  keys: readonly K[],
): { [P in K]?: Exclude<RecordEntry[P], undefined> } =>
  Object.fromEntries(
    keys.filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]]),
  ) as { [P in K]?: Exclude<RecordEntry[P], undefined> };

/** Adds the entry as a node, then its links and the node it replaces. */
function asNode(
  project: ProjectFile,
  entry: RecordEntry,
  now: string,
): { project: ProjectFile; id: string } {
  const kind = entry.kind as NodeKind;
  const added = addNode(
    project,
    {
      kind,
      text: entry.text,
      provenance: entry.provenance,
      ...stated(entry, STATED_FIELDS),
      ...(entry.concept === undefined ? {} : { concept: conceptKey(entry.concept) }),
    },
    now,
  );
  let next = link(added.project, added.node.id, entry.links ?? []);
  if (entry.supersedes !== undefined) next = supersede(next, entry.supersedes, added.node.id);
  return { project: withConcept(next, entry), id: added.node.id };
}

/** The entry's concept, created when new and linked to the entry's figure when it names one. */
function withConcept(project: ProjectFile, entry: RecordEntry): ProjectFile {
  if (entry.concept === undefined) return project;
  const next = ensureConcept(project, entry.concept).project;
  return entry.figure === undefined ? next : linkConcepts(next, entry.figure, [entry.concept]);
}

const plainNode: Handler = (project, entry, now) => {
  const { project: next, id } = asNode(project, entry, now);
  return { project: next, created: [id], predictions: [] };
};

/** For a concept or evidence entry, status names what happened now (explained, predicted, self-explained, checked). */
const conceptEvent = (status: string | undefined): ConceptEvent | undefined => {
  if (status === undefined) return undefined;
  const found = CONCEPT_EVENTS.find((s) => s === status);
  return need(found, `invalid concept event "${status}"; use ${CONCEPT_EVENTS.join(", ")}`);
};

/** Aporia's explanation is its own act; anything the person did needs their quoted words and honest assistance. */
function checkEvent(entry: RecordEntry, event: ConceptEvent | undefined): void {
  if (
    event !== undefined &&
    event !== "explained" &&
    (entry.provenance !== "person" ||
      !entry.quote ||
      entry.assistance === undefined ||
      entry.assistance === "worked")
  )
    throw new RecordError(
      `"${event}" is something the person did: it needs provenance person, their quoted words and explicit assistance (independent, guided or unknown); a worked example is not learner evidence`,
    );
}

/** The entry as a node, then the concept's event pointing at that node. */
function withConceptEvent(
  project: ProjectFile,
  entry: RecordEntry,
  name: string,
  now: string,
): { project: ProjectFile; id: string } {
  const event = conceptEvent(entry.status);
  checkEvent(entry, event);
  const node = asNode(project, { ...entry, concept: name }, now);
  if (event === undefined) return node;
  const changed = updateConcept(
    node.project,
    name,
    withEvent({ event, at: now, node: node.id, quote: entry.quote, figure: entry.figure }),
  );
  return { project: changed.project, id: node.id };
}

const concept: Handler = (project, entry, now) => {
  const name = entry.concept ?? entry.text;
  const ensured = ensureConcept(project, name);
  const node = withConceptEvent(ensured.project, entry, name, now);
  return { project: node.project, created: [ensured.concept.id, node.id], predictions: [] };
};

const evidence: Handler = (project, entry, now) => {
  const name = need(entry.concept, "evidence needs concept (the concept key)");
  const type = need(
    entry.evidenceType,
    "evidence needs evidenceType: interpret, solve, justify or transfer",
  );
  const node = withConceptEvent(project, entry, name, now);
  const updated = updateConcept(
    node.project,
    name,
    withEvidence({
      type,
      node: node.id,
      at: now,
      assistance: entry.assistance,
      limitations: entry.limitations,
    }),
  );
  return { project: updated.project, created: [node.id], predictions: [] };
};

/** A prediction is the person's, said in chat, about one figure, and kept in their literal words (decision 002: the view only draws and never speaks in the chat). */
function checkedPrediction(entry: RecordEntry): FigurePrediction {
  const figure = need(
    entry.figure,
    "a prediction needs figure: the number of the figure it predicts (aporia_show returned it)",
  );
  const quote = need(
    entry.quote,
    "a prediction needs quote: the person's literal words from the chat, exactly as they wrote or said them",
  );
  if (entry.provenance !== "person")
    throw new RecordError('a prediction is the person\'s: use provenance "person"');
  if (isNonCommittal(quote))
    throw new RecordError(
      `"${quote}" commits to nothing, so it is not a prediction and the reveal stays closed. Record it as kind ` +
        'attempt with status "declined", the figure and the quote, then offer one anchored hint or a smaller case.',
    );
  return { figure, label: quote, ...(entry.value === undefined ? {} : { value: entry.value }) };
}

/** A prediction about a concept is also something that happened to it. */
const prediction: Handler = (project, entry, now) => {
  const predicted = checkedPrediction(entry);
  const node = asNode(project, entry, now);
  const next =
    entry.concept === undefined
      ? node.project
      : updateConcept(
          node.project,
          entry.concept,
          withEvent({
            event: "predicted",
            at: now,
            node: node.id,
            quote: entry.quote,
            confidence: entry.confidence,
          }),
        ).project;
  return { project: next, created: [node.id], predictions: [predicted] };
};

/** The person's turn at the gate. A decline or a stop is theirs, quoted; a hint is Aporia's; progress commits to something. */
const attempt: Handler = (project, entry, now) => {
  const status = need(entry.status, `an attempt needs status: ${ATTEMPT_STATUSES.join(", ")}`);
  if (!(ATTEMPT_STATUSES as readonly string[]).includes(status))
    throw new RecordError(`invalid attempt status "${status}"; use ${ATTEMPT_STATUSES.join(", ")}`);
  const own = status === "hint" ? "aporia" : "person";
  if (entry.provenance !== own)
    throw new RecordError(`an attempt with status ${status} takes provenance "${own}"`);
  if (own === "person")
    need(entry.quote, `an attempt with status ${status} needs the person's quote`);
  if (status === "progress" && isNonCommittal(entry.quote))
    throw new RecordError('that reply commits to nothing; record it with status "declined"');
  const { project: next, id } = asNode(project, entry, now);
  return { project: next, created: [id], predictions: [] };
};

/** A misconception opened on the concept, with the person's words when there are any. */
function openMisconception(
  project: ProjectFile,
  entry: RecordEntry,
  name: string,
  now: string,
): { project: ProjectFile; id: string } {
  const { project: next, id } = misconceptionId(project);
  const opened = updateConcept(next, name, withMisconception(id, entry.text, now, entry.quote));
  return { project: opened.project, id };
}

/** A failed prediction or wrong answer whose kind says something about what the person believes leaves a misconception. */
const leavingMisconception =
  (handler: Handler): Handler =>
  (project, entry, now) => {
    const applied = handler(project, entry, now);
    const leaves = entry.errorKind !== undefined && LEAVES_MISCONCEPTION.includes(entry.errorKind);
    if (!leaves || entry.concept === undefined) return applied;
    const opened = openMisconception(applied.project, entry, entry.concept, now);
    return { ...applied, project: opened.project, created: [...applied.created, opened.id] };
  };

const misconception: Handler = (project, entry, now) => {
  const name = need(entry.concept, "misconception needs concept");
  if (entry.status === "closed") {
    const closed = updateConcept(project, name, closingMisconception(entry.text, now));
    return { project: closed.project, created: [], predictions: [] };
  }
  const opened = openMisconception(project, entry, name, now);
  return { project: opened.project, created: [opened.id], predictions: [] };
};

const bridge: Handler = (project, entry, now) => {
  const name = need(entry.concept, "bridge needs concept");
  const other = need(entry.links?.[0], "bridge needs links: [slug of the other project]");
  const next = confirmBridge(project, {
    concept: conceptKey(name),
    project: other,
    confirmedAt: now,
  });
  return { project: next, created: [], predictions: [] };
};

/** A change of mode: the person's intent moved; text is the reason and quote the words that showed it. */
const mode: Handler = (project, entry, now) => {
  const next = need(
    entry.mode,
    "a mode entry needs mode: learn, discover, create, build or diagnose",
  );
  const quote = need(
    entry.quote,
    "a mode entry needs quote: the person's words that changed the intent of the turn",
  );
  const switched = switchMode(project, { mode: next, reason: entry.text, quote }, now);
  return { project: switched, created: [], predictions: [] };
};

const HANDLERS: Readonly<Record<RecordKind, Handler>> = {
  concept,
  evidence: leavingMisconception(evidence),
  prediction: leavingMisconception(prediction),
  misconception,
  bridge,
  mode,
  question: plainNode,
  hypothesis: plainNode,
  assumption: plainNode,
  decision: plainNode,
  objection: plainNode,
  claim: plainNode,
  source: plainNode,
  figure: plainNode,
  symptom: plainNode,
  requirement: plainNode,
  attempt,
};

/** A batch with a stop in it ("basta", "I said stop"), recorded as such or quoted in any person entry. */
const stops = (entries: readonly RecordEntry[]): boolean =>
  entries.some(
    (e) =>
      (e.kind === "attempt" && e.status === "stopped") ||
      (e.provenance === "person" && isStop(e.quote)),
  );

/** One more aporia_record call: the Skill records once per person turn, so this counts turns. */
const counted = (project: ProjectFile): ProjectFile => ({
  ...project,
  turns: (project.turns ?? 0) + 1,
});

const refusals: readonly ((entry: RecordEntry) => string | undefined)[] = [
  (e) =>
    e.confidence !== undefined && e.kind !== "prediction"
      ? `only a prediction takes confidence (low, medium or high, as the person stated it): remove confidence from this ${e.kind} entry`
      : undefined,
  (e) =>
    e.errorKind !== undefined && e.kind !== "prediction" && e.kind !== "evidence"
      ? `only a prediction or evidence takes errorKind (slip, blank, wrong_tool or misconception): remove errorKind from this ${e.kind} entry`
      : undefined,
  (e) =>
    e.errorKind !== undefined && LEAVES_MISCONCEPTION.includes(e.errorKind) && !e.concept
      ? `errorKind ${e.errorKind} leaves an open misconception, so the entry needs concept: the concept key the wrong idea belongs to`
      : undefined,
];

/** An entry that puts a field where it does not belong is refused, naming the field to move or fill. */
function checked(entry: RecordEntry): RecordEntry {
  const refusal = refusals.map((rule) => rule(entry)).find((message) => message !== undefined);
  if (refusal !== undefined) throw new RecordError(refusal);
  return entry;
}

/** Applies every entry in order, as one turn; the first invalid one aborts the whole batch. */
export function applyRecord(
  project: ProjectFile,
  entries: readonly RecordEntry[],
  now: string,
): Applied {
  const applied = entries.reduce<Applied>(
    (acc, entry) => {
      const applied = HANDLERS[entry.kind](acc.project, checked(entry), now);
      return {
        project: applied.project,
        created: [...acc.created, ...applied.created],
        predictions: [...acc.predictions, ...applied.predictions],
      };
    },
    { project: counted(project), created: [], predictions: [] },
  );
  return stops(entries) ? { ...applied, project: stopped(applied.project) } : applied;
}
