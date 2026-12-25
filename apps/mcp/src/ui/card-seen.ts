// Whether a host drew the card of a figure. Claude Code and Codex declare no MCP Apps capability even inside a host that
// draws cards, so the server watches for the one thing only such a host does: it reads the view resource after
// aporia_show. The note lives under APORIA_HOME because `--orca-visual` is another process, and Codex hands its MCP
// servers no chat variables.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const noteOf = (home: string, project: string, figure: number): string =>
  join(home, "cards", `${project}.fig-${String(figure)}`);

export const cardSeen = (home: string, project: string, figure: number): boolean =>
  existsSync(noteOf(home, project, figure));

/** A note that cannot be written only costs a duplicate, so it never fails the tool call or the resource read. */
function attempt(write: () => void): void {
  try {
    write();
  } catch (error) {
    process.stderr.write(`aporia: card note not saved: ${String(error)}\n`);
  }
}

export interface CardWitness {
  /** aporia_show opened a card: what an earlier host drew no longer counts. */
  opened(project: string, figure: number): void;
  /** The host read the view resource: it drew the card opened last. */
  drawn(): void;
}

export function createCardWitness(home: string): CardWitness {
  let pending: string | undefined;
  return {
    opened(project, figure) {
      const note = noteOf(home, project, figure);
      pending = note;
      attempt(() => {
        rmSync(note, { force: true });
      });
    },
    drawn() {
      const note = pending;
      if (note === undefined) return;
      pending = undefined;
      attempt(() => {
        mkdirSync(join(home, "cards"), { recursive: true });
        writeFileSync(note, "");
      });
    },
  };
}
