// The mode timeline: where a project started, every switch the person's intent caused, and which mode each node was
// recorded in. Modes are internal: these texts are for the agent, never names to say to the person.
import type { Mode, ModeChange, ProjectFile } from "./types.js";

/** How the timeline says each mode. */
export const MODE_GERUND: Readonly<Record<Mode, string>> = {
  learn: "learning",
  discover: "discovering",
  create: "creating",
  build: "building",
  diagnose: "diagnosing",
};

/** A switch the agent recorded: the new mode, why, and the person's words that showed it. */
export interface ModeSwitch {
  readonly provisional?: boolean;
  readonly mode: Mode;
  readonly reason: string;
  readonly quote?: string | undefined;
}

/** Record batches the flapping note looks back over, and the switches it allows in them. */
const FLAP_WINDOW = 3;
const FLAP_LIMIT = 2;

/** The first entry of a new project's timeline. */
export const firstChange = (start: ModeSwitch, at: string): ModeChange => ({
  mode: start.mode,
  at,
  reason: start.reason,
  ...(start.quote === undefined ? {} : { quote: start.quote }),
  seq: 0,
  turn: 0,
});

/** The project's timeline; a project older than the timeline has been in its mode from the start. */
export const historyOf = (project: ProjectFile): readonly ModeChange[] =>
  project.modeHistory ?? [
    firstChange({ mode: project.mode, reason: "set at the start" }, project.createdAt),
  ];

/** Confirm a newly inferred reopen only; historical learner records remain untouched. */
function confirmReopen(project: ProjectFile, change: ModeSwitch, now: string): ProjectFile {
  const prior = project.modeHistory?.at(-1);
  if (!prior?.provisional || prior.quote !== undefined || change.quote === undefined)
    return project;
  const confirmed = { ...prior };
  delete confirmed.provisional;
  return {
    ...project,
    modeHistory: [
      ...(project.modeHistory ?? []).slice(0, -1),
      { ...confirmed, reason: change.reason, quote: change.quote, at: now },
    ],
  };
}

/** The project in the new mode, with the switch appended; unchanged when it is already in that mode. */
export function switchMode(project: ProjectFile, change: ModeSwitch, now: string): ProjectFile {
  if (change.mode === project.mode) return confirmReopen(project, change, now);
  const entry: ModeChange = {
    mode: change.mode,
    ...(change.provisional === true ? { provisional: true } : {}),
    from: project.mode,
    at: now,
    reason: change.reason,
    ...(change.quote === undefined ? {} : { quote: change.quote }),
    seq: project.seq,
    turn: project.turns ?? 0,
  };
  return { ...project, mode: change.mode, modeHistory: [...historyOf(project), entry] };
}

/** The last switch, when the project has had one. */
export const lastSwitch = (project: ProjectFile): ModeChange | undefined =>
  historyOf(project)
    .filter((c) => c.from !== undefined)
    .at(-1);

/** A gentle note when the mode changed more than twice in the last three recorded updates. */
export function flapNote(project: ProjectFile): string | undefined {
  const turn = project.turns ?? 0;
  const recent = historyOf(project).filter(
    (c) => c.from !== undefined && c.turn > turn - FLAP_WINDOW,
  );
  return recent.length > FLAP_LIMIT
    ? `Note: the mode changed ${String(recent.length)} times in the last ${String(FLAP_WINDOW)} recorded updates; keep one stance unless the person's intent has clearly changed.`
    : undefined;
}

/** The allocation number of an id (`n12` → 12); ids carry the project's seq when they were made. */
const seqOfId = (id: string): number => Number(id.slice(1));

/** The mode the project was in when the id was allocated. */
export function modeOfId(history: readonly ModeChange[], id: string): Mode {
  const seq = seqOfId(id);
  const current = history.filter((c) => c.seq < seq).at(-1) ?? history[0];
  return current?.mode ?? "learn";
}

/** Every mode the project has been in, in the order it first entered them. */
export const modesUsed = (project: ProjectFile): Mode[] => [
  ...new Set(historyOf(project).map((c) => c.mode)),
];

const quoted = (c: ModeChange): string => (c.quote === undefined ? "" : ` ("${c.quote}")`);

/** One step of the timeline in words. */
function stepText(change: ModeChange, index: number, earlier: readonly ModeChange[]): string {
  const gerund = MODE_GERUND[change.mode];
  if (index === 0) return `started ${gerund}`;
  const verb =
    change.provisional === true
      ? "provisionally switched to"
      : earlier.some((c) => c.mode === change.mode)
        ? "back to"
        : "switched to";
  return `${verb} ${gerund} when ${change.reason}${quoted(change)}`;
}

/** The timeline in one short line: "started diagnosing; switched to learning when …; back to diagnosing when …". */
export function timelineText(project: ProjectFile): string {
  const history = historyOf(project);
  const steps = history.map((c, i) => stepText(c, i, history.slice(0, i)));
  return `Mode timeline: ${steps.join("; ")}.`;
}
