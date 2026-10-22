// The commit-and-reveal flow (docs/UX.md §4): the person's prediction goes to the server, their mark shows first, and
// the answer follows after a beat. The shell supplies the state; this owns the sequence and its timer.
import type { Prediction } from "../../src/shared/types.js";
import { committedMessage } from "./predict/draft.js";
import type { ShellHost } from "./shell-host.js";
import { canCommit, type Draft } from "./state/machine.js";
import { commitDraft } from "./sync.js";

/** The beat between the person's mark appearing and the answer being revealed. */
export const REVEAL_MS = 900;

export interface RevealHooks {
  /** The mark replaces the editable prediction. */
  readonly dropPredict: () => void;
  /** The answer is showing: refresh what depends on it (readouts, save, context, study rail). */
  readonly revealed: () => void;
}

export class RevealFlow {
  private timer: unknown;

  constructor(
    private readonly host: ShellHost,
    private readonly hooks: RevealHooks,
  ) {}

  /** Sends the draft; on success the mark shows and the reveal is scheduled, on failure the person is told. */
  async commit(): Promise<void> {
    const { host } = this;
    const { ref, draft } = host.model();
    if (!ref || !draft || !canCommit(host.model())) return;
    host.dispatch({ type: "commit" });
    host.render();
    const done = await commitDraft(host.port, ref, draft);
    if (!host.model().committing) return;
    if (done) {
      this.committed(done.prediction, done.truth, draft);
      return;
    }
    host.dispatch({ type: "commitFailed", notice: host.text().t("widget.commitFailed") });
    host.render();
  }

  /** Drops a pending reveal, as when the session it belonged to goes away. */
  cancel(): void {
    this.host.timers.clear(this.timer);
  }

  /** The mark shows first ("predicted"); the answer follows after a beat, at once under reduced motion. */
  private committed(prediction: Prediction, truth: unknown, draft: Draft): void {
    const { host } = this;
    const ref = host.model().ref;
    const text = host.text();
    host.dispatch({ type: "committed", prediction, truth });
    this.hooks.dropPredict();
    host.layout().live.announce(text.t("widget.committed", { label: prediction.label }));
    if (ref) void host.port.sendText(committedMessage(ref, draft, text.t));
    host.session()?.reveal("predicted");
    host.render();
    this.cancel();
    this.timer = host.timers.set(
      () => {
        this.reveal();
      },
      host.reducedMotion ? 0 : REVEAL_MS,
    );
  }

  private reveal(): void {
    const { host } = this;
    this.timer = undefined;
    host.dispatch({ type: "reveal" });
    host.session()?.reveal(host.model().phase);
    host.layout().live.announce(host.text().t("widget.revealing"));
    this.hooks.revealed();
  }
}
