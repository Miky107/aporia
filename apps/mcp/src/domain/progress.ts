// What progress means in each mode, computed from the recorded nodes: no scores, no percentages, only what is there.
// Nodes of kinds several modes share (hypotheses, decisions, questions) count for the mode they were recorded in; kinds
// that belong to one mode (symptoms, requirements) and concepts count wherever they were recorded.
import { happenedText } from "./concepts.js";
import { historyOf, MODE_GERUND, modeOfId, modesUsed } from "./modes.js";
import { liveNodes } from "./nodes.js";
import type { Concept, Mode, ProjectFile, StoredNode } from "./types.js";

/** Node statuses progress reads. A new status is recorded as a new node that supersedes the old one. */
export const PROGRESS_STATUSES = {
  hypothesis: ["open", "supported", "refuted"],
  symptom: ["open", "explained"],
  requirement: ["open", "met", "unmet"],
  decision: ["intention", "alternative"],
} as const;

interface Scope {
  readonly project: ProjectFile;
  /** Live nodes recorded while the project was in this mode. */
  readonly own: readonly StoredNode[];
  /** Every live node. */
  readonly all: readonly StoredNode[];
}

const ofKind = (nodes: readonly StoredNode[], kind: StoredNode["kind"]): StoredNode[] =>
  nodes.filter((n) => n.kind === kind);

const withStatus = (nodes: readonly StoredNode[], ...statuses: string[]): StoredNode[] =>
  nodes.filter((n) => n.status !== undefined && statuses.includes(n.status));

const said = (n: StoredNode): string => `"${n.quote ?? n.text}"`;

/** A hypothesis is tested once it has a verdict or an evidence node points to it. */
function tested(scope: Scope, hypotheses: readonly StoredNode[]): StoredNode[] {
  const evidence = new Set(ofKind(scope.all, "evidence").map((n) => n.id));
  const pointed = new Set(scope.project.edges.filter((e) => evidence.has(e.from)).map((e) => e.to));
  return hypotheses.filter(
    (h) => withStatus([h], "supported", "refuted").length > 0 || pointed.has(h.id),
  );
}

const conceptText = (c: Concept): string => {
  const types = [...new Set(c.evidence.map((e) => e.type))];
  return `'${c.title}' ${happenedText(c)}${types.length === 0 ? "" : ` (evidence: ${types.join(", ")})`}`;
};

function learn({ project }: Scope): string {
  const open = project.concepts.flatMap((c) => c.misconceptions.filter((m) => m.open));
  if (project.concepts.length === 0) return "no concept recorded yet";
  const misconceptions = open.length === 0 ? "" : `; ${String(open.length)} open misconception(s)`;
  return `${String(project.concepts.length)} concept(s): ${project.concepts.map(conceptText).join(", ")}${misconceptions}`;
}

function discover(scope: Scope): string {
  const hypotheses = ofKind(scope.own, "hypothesis");
  const questions = ofKind(scope.own, "question").length;
  const refuted = withStatus(hypotheses, "refuted").length;
  return (
    `${String(questions)} question(s); ${String(hypotheses.length)} hypothesis(es) formulated, ` +
    `${String(tested(scope, hypotheses).length)} tested, ${String(refuted)} refuted`
  );
}

function create(scope: Scope): string {
  const intention = withStatus(ofKind(scope.all, "decision"), "intention").at(-1);
  const decisions = ofKind(scope.own, "decision").filter((d) => d.status !== "intention");
  const quoted = decisions.filter((d) => d.quote !== undefined).length;
  const kept =
    intention === undefined
      ? "the intention is not recorded yet"
      : `intention kept: ${said(intention)}`;
  return `${kept}; ${String(decisions.length)} decision(s), ${String(quoted)} with the person's reason in their words`;
}

function build(scope: Scope): string {
  const requirements = ofKind(scope.all, "requirement");
  const met = withStatus(requirements, "met").length;
  const unmet = withStatus(requirements, "unmet").length;
  const alternatives = withStatus(scope.own, "alternative").length;
  const decisions = ofKind(scope.own, "decision").filter((d) => d.status !== "alternative").length;
  return (
    `${String(requirements.length)} requirement(s): ${String(met)} met, ${String(unmet)} unmet, ` +
    `${String(requirements.length - met - unmet)} not checked yet; ${String(alternatives)} alternative(s) compared; ${String(decisions)} decision(s)`
  );
}

function diagnose(scope: Scope): string {
  const symptoms = ofKind(scope.all, "symptom");
  const explained = withStatus(symptoms, "explained").length;
  const causes = ofKind(scope.own, "hypothesis");
  const ruledOut = withStatus(causes, "refuted").length;
  const supported = withStatus(causes, "supported").length;
  const fix = ofKind(scope.own, "decision").at(-1);
  return (
    `${String(symptoms.length)} symptom(s), ${String(explained)} explained; ${String(ruledOut)} cause(s) ruled out, ` +
    `${String(supported)} supported, ${String(causes.length - ruledOut - supported)} still open; ` +
    (fix === undefined ? "no fix decided yet" : `fix decided: ${said(fix)}`)
  );
}

const PROGRESS: Readonly<Record<Mode, (scope: Scope) => string>> = {
  learn,
  discover,
  create,
  build,
  diagnose,
};

/** Progress in one mode, in words. */
export function modeProgress(project: ProjectFile, mode: Mode): string {
  const history = historyOf(project);
  const all = liveNodes(project);
  const own = all.filter((n) => modeOfId(history, n.id) === mode);
  return PROGRESS[mode]({ project, own, all });
}

/** One line per mode the project has been in, in the order it entered them. */
export const progressLines = (project: ProjectFile): string[] =>
  modesUsed(project).map((mode) => `- ${MODE_GERUND[mode]}: ${modeProgress(project, mode)}`);
