// Which mode a goal or a turn asks for. The agent reads the cues below by meaning and passes the mode; the server never
// matches words of any human language to pick one.
import type { Mode } from "./types.js";

/** What a mode is for, which the agent reads in the meaning of a message to choose it. */
export interface ModeCue {
  readonly mode: Mode;
  readonly cue: string;
}

/** The Skill's table of what each mode is for, in the order the agent should weigh it. */
export const MODE_CUES: readonly ModeCue[] = [
  {
    mode: "diagnose",
    cue: "something fails or happens and they want the cause: an error, a log, a symptom",
  },
  {
    mode: "discover",
    cue: "which question is worth asking, whether an idea is new or a result real, a hypothesis or an experiment; a paper to understand is learning",
  },
  {
    mode: "create",
    cue: "a vague idea for a work of their own: a story, a film, a song, a piece",
  },
  {
    mode: "build",
    cue: "design, build or solve something against a requirement",
  },
  {
    mode: "learn",
    cue: "understand or learn an idea (the fallback when nothing else fits)",
  },
];

/** The mode a project starts in when the agent passes none: learn, the fallback of the cues above. */
export const DEFAULT_MODE: Mode = "learn";

/** The sentence the briefing adds when the agent passed no mode and the server used the default. */
export const DEFAULT_MODE_NOTE = `Mode defaulted to ${DEFAULT_MODE}: none was passed. Record kind mode when the person's intent is another.`;
