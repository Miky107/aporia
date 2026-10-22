// The display modes of the figure (inline, picture-in-picture, fullscreen): applying the one the host is in, and the
// height the stage may take in each. Fullscreen is the same figure, larger. The view never asks for a mode: hosts give
// fullscreen in their own chrome, so the view draws no Expand icon of its own (docs/UX.md §3).
import type { McpUiDisplayMode } from "@modelcontextprotocol/ext-apps";

import type { ShellHost } from "./shell-host.js";

export interface DisplayHooks {
  /** The stage width changed because the mode did. */
  readonly resize: (width: number) => void;
}

export class DisplayFlow {
  private current: McpUiDisplayMode = "inline";

  constructor(
    private readonly host: ShellHost,
    private readonly hooks: DisplayHooks,
  ) {}

  get mode(): McpUiDisplayMode {
    return this.current;
  }

  /** Applies `mode` and lays the figure out again at the new width. */
  set(mode: McpUiDisplayMode): void {
    const { host } = this;
    this.current = mode;
    host.doc.documentElement.dataset["display"] = mode;
    host.render();
    this.hooks.resize(host.layout().stage.width());
  }

  /** Fullscreen gives the figure the window less a margin; picture-in-picture keeps it small. */
  maxHeight(): number {
    if (this.current === "pip") return 240;
    if (this.current !== "fullscreen") return 620;
    return Math.max(260, (this.host.doc.defaultView?.innerHeight ?? 800) - 96);
  }
}
