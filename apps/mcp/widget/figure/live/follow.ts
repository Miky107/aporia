// Follows the figure on screen (decision 003): reads `figure_state` with `follow` through the live poll and hands the shell
// any state whose display revision, version, phase or newer-version notice differs from what the view shows. An older
// version the person opened on purpose is never followed.
import { TOOL, type FigureStateResult, type ShowMeta } from "../../../src/shared/types.js";
import type { Timers } from "../../shared/debounce.js";
import type { HostPort } from "../../shared/host.js";
import { figureStateOf } from "../../shared/tool-result.js";
import type { FigureModel } from "../state/machine.js";
import { bindWake, LivePoll } from "./poll.js";

export interface FollowHost {
  readonly port: HostPort;
  readonly doc: Document;
  readonly timers: Timers;
  readonly model: () => FigureModel;
  /** A newer state of the figure arrived: show it in place. */
  readonly apply: (s: FigureStateResult) => void;
}

/**
 * True when `s` changes what the view shows: another version, phase or newer-version notice, or a display revision
 * other than `rev` (unknown `rev` only takes the baseline). O(1).
 */
export function liveChanged(
  model: FigureModel,
  rev: number | undefined,
  s: FigureStateResult,
): boolean {
  const ref = model.ref;
  if (!ref) return false;
  return (
    s.version !== ref.version ||
    (model.phase !== "error" && s.state !== model.phase) ||
    s.newerVersion !== model.newerVersion ||
    (rev !== undefined && (s.rev ?? 0) !== rev)
  );
}

export class LiveFollow {
  private readonly poll: LivePoll;
  private readonly unbind: () => void;
  private rev: number | undefined;

  constructor(private readonly host: FollowHost) {
    this.poll = new LivePoll({
      timers: host.timers,
      now: () => Date.now(),
      visible: () => host.doc.visibilityState !== "hidden",
      read: () => this.read(),
    });
    this.unbind = bindWake(host.doc, this.poll);
  }

  /** Follows the figure `meta` shows, unless it is an older version (`newer`). */
  follow(meta: ShowMeta, newer: number | undefined): void {
    this.rev = meta.rev;
    if (newer === undefined) this.poll.start();
    else this.poll.stop();
  }

  /** Stops for good (teardown). */
  close(): void {
    this.poll.stop();
    this.unbind();
  }
  /** Keep a rejected replacement on its last usable version until another explicit update. */
  suspend(): void {
    this.poll.stop();
  }

  private async read(): Promise<boolean> {
    const ref = this.host.model().ref;
    if (!ref) return false;
    const meta = this.host.model().meta;
    const known =
      this.rev === undefined || !meta
        ? {}
        : {
            known: { rev: this.rev, state: meta.state, locale: meta.localization.locale },
          };
    const reply = await this.host.port.callTool(TOOL.figureState, {
      ...ref,
      follow: true,
      ...known,
    });
    const s = figureStateOf(reply);
    if (!s) return false;
    const changed = liveChanged(this.host.model(), this.rev, s);
    this.rev = s.rev ?? 0;
    if (changed) this.host.apply(s);
    return changed;
  }
}
