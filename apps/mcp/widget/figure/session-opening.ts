import { prepareSession, type PreparedSession } from "./prepare-session.js";
import type { SessionOptions } from "./session.js";
import type { FigureViewState } from "../../src/shared/types.js";
import type { FigureModel } from "./state/machine.js";
export interface PendingSession {
  readonly key: string;
  model: FigureModel;
  readonly view: FigureViewState;
  readonly height: number;
}
interface OpeningPort {
  ready(prepared: PreparedSession, target: PendingSession): void;
  failed(reason: string): void;
}
/** The latest request owns publication; stale asynchronous work always releases its resources. */
export class SessionOpening {
  private revision = 0;
  pending: PendingSession | undefined;
  constructor(
    private readonly port: OpeningPort,
    private readonly prepare = prepareSession,
  ) {}
  updatePending(key: string, model: FigureModel): boolean {
    const current = this.pending;
    if (
      !current ||
      current.key !== key ||
      JSON.stringify(current.model.meta?.localization) !== JSON.stringify(model.meta?.localization)
    )
      return false;
    current.model = model;
    return true;
  }
  start(target: PendingSession, options: SessionOptions): void {
    this.pending = target;
    const revision = ++this.revision;
    void this.prepare(options)
      .then((prepared) => {
        if (revision !== this.revision || !this.pending) {
          prepared.dispose();
          return;
        }
        const current = this.pending;
        this.pending = undefined;
        try {
          this.port.ready(prepared, current);
        } catch (error) {
          prepared.dispose();
          this.port.failed(error instanceof Error ? error.message : "commit failure");
        }
      })
      .catch((error: unknown) => {
        if (revision !== this.revision) return;
        this.pending = undefined;
        this.port.failed(error instanceof Error ? error.message : "render failure");
      });
  }
  cancel(): void {
    this.revision += 1;
    this.pending = undefined;
  }
}
