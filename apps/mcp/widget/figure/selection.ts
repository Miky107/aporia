// What the person pointed at on the figure: a tap highlights an element, the engines focus it, and the model learns it
// through the context. Taps count only while the figure may be explored; the view never sends a message about them.
import type { ShellHost } from "./shell-host.js";

export interface Selected {
  readonly id: string;
  readonly label: string;
}

export interface SelectionHooks {
  /** True while the person may explore the figure (revealed, or no question). */
  readonly allowed: () => boolean;
  /** The selection changed, so the model's context is stale. */
  readonly changed: () => void;
}

export class SelectionFlow {
  private picked: Selected | undefined;

  constructor(
    private readonly host: ShellHost,
    private readonly hooks: SelectionHooks,
  ) {}

  get current(): Selected | undefined {
    return this.picked;
  }

  /** Highlights `id`, naming it `label` for the person and the model; ignored while the figure is not explorable. */
  select(id: string, label: string): void {
    if (!this.hooks.allowed()) return;
    const { host } = this;
    const layout = host.layout();
    this.picked = { id, label };
    layout.stage.markSelected([id]);
    host.session()?.highlight?.([id]);
    layout.live.announce(host.text().t("widget.selected", { target: label }));
    this.hooks.changed();
  }

  restore(id: string, label = id): void {
    this.picked = { id, label };
    this.host.layout().stage.markSelected([id]);
    this.host.session()?.highlight?.([id]);
  }

  /** Forgets the selection, as when its session goes away. */
  clear(): void {
    if (this.picked) this.host.layout().live.announce("");
    this.picked = undefined;
  }
}
