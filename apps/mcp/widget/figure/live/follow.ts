// Follows the figure on screen (decision 003: one live figure, updated in place and kept live by polling): reads `figure_state` with `follow` through the live poll and hands the shell
// any state whose display revision, version, phase or newer-version notice differs from what the view shows. An older
// version the person opened on purpose is never followed. Only the figure's live card follows. Decision 004: the newest card of a figure is live and earlier cards are history.
// When the server names another live card, this one stops, applies nothing and tells the shell it is superseded.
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
  /** Another card of the figure is live: this card keeps what it shows. */
  readonly superseded: () => void;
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
  private card: string | undefined;
  private seen: string | undefined;
  private generation = 0;
  private closed = false;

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
    if (this.closed) return;
    this.generation += 1;
    this.rev = meta.rev;
    this.card = meta.card;
    this.seen = identity(meta, newer);
    if (newer === undefined) this.poll.start();
    else this.poll.stop();
  }

  /** Stops reading until the next `follow` (a card that a newer one superseded). */
  stop(): void {
    this.generation += 1;
    this.poll.stop();
  }

  /** Stops for good (teardown). */
  close(): void {
    this.closed = true;
    this.generation += 1;
    this.poll.stop();
    this.unbind();
  }
  private owns(generation: number, ref: NonNullable<FigureModel["ref"]>): boolean {
    const current = this.host.model().ref;
    return (
      !this.closed &&
      this.generation === generation &&
      current?.project === ref.project &&
      current.figure === ref.figure &&
      current.version === ref.version
    );
  }

  /** The figure_state arguments of one read: the figure on screen, this card, and what the view already knows. */
  private request(ref: NonNullable<FigureModel["ref"]>): Record<string, unknown> {
    const meta = this.host.model().meta;
    const known =
      this.rev === undefined || !meta
        ? {}
        : { known: { rev: this.rev, state: meta.state, locale: meta.localization.locale } };
    return {
      ...ref,
      ...(this.card === undefined ? {} : { card: this.card }),
      follow: true,
      ...known,
    };
  }

  private async read(): Promise<boolean> {
    const generation = this.generation,
      ref = this.host.model().ref;
    if (!ref) return false;
    const reply = await this.host.port.callTool(TOOL.figureState, this.request(ref));
    if (!this.owns(generation, ref)) return false;
    const s = figureStateOf(reply);
    return s ? this.settle(s) : false;
  }

  /** Applies what a read found: nothing when another card is live (this one is history), else a change in place. */
  private settle(s: FigureStateResult): boolean {
    if (s.card !== this.card) {
      this.stop();
      this.host.superseded();
      return false;
    }
    const signature = identity(s, s.newerVersion);
    if (signature === this.seen) return false;
    this.seen = signature;
    const changed = liveChanged(this.host.model(), this.rev, s);
    this.rev = s.rev ?? 0;
    if (changed) this.host.apply(s);
    return changed;
  }
}

function identity(meta: ShowMeta, newer: number | undefined): string {
  return JSON.stringify([
    meta.project,
    meta.figure,
    meta.version,
    meta.rev,
    meta.state,
    meta.localization.locale,
    newer,
  ]);
}
