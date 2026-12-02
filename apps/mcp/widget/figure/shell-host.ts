import type { Diag } from "./live/diag.js";
// What the shell lends to the flows it delegates to (reveal, display): the host port, the clock, and read access to the
// current model, text, layout and session, plus the two ways to act on them. Reads are functions because the shell
// replaces its layout and session over its lifetime.
import type { HostPort } from "../shared/host.js";
import type { Text } from "../shared/i18n.js";
import type { Timers } from "../shared/debounce.js";
import type { Layout } from "./layout.js";
import type { FigureSession } from "./session.js";
import type { FigureEvent, FigureModel } from "./state/machine.js";

export interface ShellHost {
  readonly port: HostPort;
  readonly doc: Document;
  readonly timers: Timers;
  readonly reducedMotion: boolean;
  readonly model: () => FigureModel;
  readonly text: () => Text;
  readonly layout: () => Layout;
  readonly session: () => FigureSession | undefined;
  readonly dispatch: (e: FigureEvent) => void;
  readonly render: () => void;
}

export interface ShellOptions {
  readonly doc: Document;
  readonly port: HostPort;
  readonly reducedMotion: boolean;
  readonly timers?: Timers;
  /** A standalone view has a fixed publication and no server to follow. */
  readonly offline?: boolean;
  /** Diagnostics for the server log (view_log); nothing by default. */
  readonly diag?: Diag;
}
