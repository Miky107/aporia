// What the person pointed at on the figure: a tap either places a prediction target or selects an element, which the
// figure highlights, the engines focus, and the person can ask about in chat.
import type { ShellHost } from "./shell-host.js";
import type { PredictView } from "./view/predict.js";

export interface Selected {
  readonly id: string;
  readonly label: string;
}

export interface SelectionHooks {
  /** The open prediction, when there is one: its targets take taps first. */
  readonly predict: () => PredictView | undefined;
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

  /** A tap on the stage: a prediction target when one is open and names it, else a selection. */
  tap(id: string, label: string): void {
    const p = this.hooks.predict();
    if (p?.targets?.includes(id) === true) this.host.layout().stage.markSelected(p.tap(id, label));
    else this.select(id, label);
  }

  /** Selects `id`, naming it `label` for the person and the model. */
  select(id: string, label: string): void {
    const { host } = this;
    const layout = host.layout();
    this.picked = { id, label };
    layout.stage.markSelected([id]);
    host.session()?.focus([id]);
    layout.live.announce(host.text().t("widget.selected", { target: label }));
    layout.ask.show(label);
    this.hooks.changed();
  }

  /** Sends the chat a question about the selected element. */
  askAbout(): void {
    const { host } = this;
    const target = this.picked?.label;
    const ref = host.model().ref;
    if (target === undefined || !ref) return;
    void host.port.sendText(host.text().t("widget.askMessage", { target, n: ref.figure }));
  }

  /** Forgets the selection, as when its session goes away. */
  clear(): void {
    this.picked = undefined;
  }
}
