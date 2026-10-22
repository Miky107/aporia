// The display modes of the figure (inline, picture-in-picture, fullscreen) and the study rail that fullscreen adds:
// asking the host for a mode, applying the granted one, and the height the stage may take in each.
import type { McpUiDisplayMode } from "@modelcontextprotocol/ext-apps";

import { mount } from "../shared/dom.js";
import type { ShellHost } from "./shell-host.js";
import { studyRail, type StudyRail } from "./study/rail.js";

export interface DisplayHooks {
  /** The stage width changed because the mode did. */
  readonly resize: (width: number) => void;
  /** The rail asked to open another figure or version of the project. */
  readonly openVersion: (figure: number, version: number) => void;
}

export class DisplayFlow {
  private current: McpUiDisplayMode = "inline";
  private rail: StudyRail | undefined;

  constructor(
    private readonly host: ShellHost,
    private readonly hooks: DisplayHooks,
  ) {}

  get mode(): McpUiDisplayMode {
    return this.current;
  }

  /** Asks the host for `mode`; applies whatever it grants. */
  request(mode: McpUiDisplayMode): void {
    void this.host.port.requestDisplay(mode).then((granted) => {
      if (granted) this.set(granted);
    });
  }

  /** Applies `mode`: fullscreen mounts the rail, any other mode closes it. */
  set(mode: McpUiDisplayMode): void {
    const { host } = this;
    this.current = mode;
    host.doc.documentElement.dataset["display"] = mode;
    if (mode === "fullscreen") this.ensureRail();
    else host.layout().setRailOpen(false);
    host.render();
    this.hooks.resize(host.layout().stage.width());
  }

  /** Mounts the rail once and points it at the current figure. */
  ensureRail(): void {
    this.rail ??= this.mountRail();
    const ref = this.host.model().ref;
    if (ref) this.rail.show(ref);
  }

  /** The answer is out: the rail re-reads the project, if it is mounted. */
  refreshRail(): void {
    const ref = this.host.model().ref;
    if (ref) this.rail?.show(ref, true);
  }

  /** The layout was rebuilt, so the rail's container is gone. */
  dropRail(): void {
    this.rail = undefined;
  }

  /** Fullscreen gives the figure the window less the chrome; picture-in-picture keeps it small. */
  maxHeight(): number {
    if (this.current === "pip") return 240;
    if (this.current !== "fullscreen") return 620;
    return Math.max(260, (this.host.doc.defaultView?.innerHeight ?? 800) - 240);
  }

  private mountRail(): StudyRail {
    const { host } = this;
    const layout = host.layout();
    const rail = studyRail({
      text: host.text(),
      port: host.port,
      tour: layout.tourFull.el,
      onOpen: this.hooks.openVersion,
      onClose: () => {
        host.layout().setRailOpen(false);
      },
    });
    mount(layout.rail, rail.el);
    return rail;
  }
}
