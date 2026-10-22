// Direct manipulation of the figure once it may be explored (docs/UX.md §3): hovering, focusing or tapping a part shows
// its tooltip; tapping a graph node lights its neighbours and its callout and, on a staged graph, steps to its stage;
// marks bound to a param drag along it. What the person does reaches the model through the shell (context and trail).
import type { FigureSession } from "../session.js";
import type { ShellHost } from "../shell-host.js";
import { bindSweep } from "./sweep.js";
import { bindDrags, markDrags, type DragHost, type Pt } from "./drag.js";
import { draggablesOf, neighboursOf, nodeOfKey, stepOfTap, type Draggable } from "./targets.js";
import { tipText, tipView, type TipView } from "./tip.js";

export interface InteractHooks {
  /** True while the person may explore the figure (revealed, or no question). */
  readonly allowed: () => boolean;
  /** Shows params as they move (a drag, a tapped stage). */
  readonly input: (partial: Readonly<Record<string, number>>) => void;
  /** A value the person settled on: one trail step. */
  readonly settle: (param: string, value: number) => void;
}

const KEYED = "[data-key],[data-id]";
/** How long a tapped part's tooltip stays on a touch screen. */
const TAP_TIP_MS = 2200;

const keyOf = (n: Element): string => n.getAttribute("data-key") ?? n.getAttribute("data-id") ?? "";

export class InteractFlow {
  private tip: TipView | undefined;
  private unbind: (() => void)[] = [];
  private drags: readonly Draggable[] = [];
  private session: FigureSession | undefined;
  private tipTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly host: ShellHost,
    private readonly hooks: InteractHooks,
  ) {}

  /** Binds the pointer, focus and drag handling for a freshly painted session. */
  mount(session: FigureSession, spec: unknown): void {
    this.dispose();
    this.session = session;
    const stage = this.host.layout().stage;
    const box = stage.host.parentElement ?? stage.host;
    this.tip = tipView(box);
    this.drags = draggablesOf(spec, session.controls);
    this.unbind = [
      this.bindHover(stage.host),
      bindDrags(this.drags, this.dragHost(stage.host)),
      bindSweep(stage.host, session.controls, {
        ...this.hooks,
        input: (param, value) => {
          this.hooks.input({ [param]: value });
        },
      }),
    ];
    this.refresh();
  }

  /** Marks the draggable marks again (a repaint may replace them) or clears them while the figure is a question. */
  refresh(): void {
    const host = this.host.layout().stage.host;
    markDrags(host, this.hooks.allowed() ? this.drags : [], this.dragHost(host));
  }

  /** A tap or Enter on `node`: its tooltip, its neighbours and callout lit, and a staged graph stepped to it. */
  tapped(node: Element): void {
    if (!this.hooks.allowed()) return;
    this.flashTip(node);
    const graph = node.closest("[data-primitive]")?.getAttribute("data-id") ?? "";
    const id = nodeOfKey(keyOf(node));
    const target = node.closest("[data-callout]")?.getAttribute("data-target") ?? "";
    if (id !== undefined) this.relate(graph, id);
    else if (target !== "") this.relateTarget(target);
  }

  dispose(): void {
    this.unbind.forEach((u) => {
      u();
    });
    this.unbind = [];
    this.tip?.el.remove();
    this.tip = undefined;
    if (this.tipTimer !== undefined) clearTimeout(this.tipTimer);
  }

  /** Lights the node's neighbours and the callouts at it, and steps a staged graph to the node's stage. */
  private relate(graph: string, node: string): void {
    const host = this.host.layout().stage.host;
    const spec = this.host.model().meta?.spec;
    const near = neighboursOf(spec, graph, node).map((n) => `node:${n}`);
    this.mark(host, near, `${graph}.${node}`);
    const step = stepOfTap(spec, graph, node);
    if (!step) return;
    this.hooks.input({ [step.param]: step.value });
    this.hooks.settle(step.param, step.value);
  }

  /** A tapped callout lights the piece it names. */
  private relateTarget(target: string): void {
    const host = this.host.layout().stage.host;
    const [graph = "", piece = ""] = target.split(".");
    this.mark(host, piece === "" ? [] : [`node:${piece}`], target);
    if (graph !== "" && piece !== "") this.session?.focus([target]);
  }

  private mark(host: HTMLElement, near: readonly string[], target: string): void {
    for (const n of Array.from(host.querySelectorAll(".is-near"))) n.classList.remove("is-near");
    for (const n of Array.from(host.querySelectorAll(KEYED)))
      if (near.includes(n.getAttribute("data-key") ?? "")) n.classList.add("is-near");
    for (const n of Array.from(host.querySelectorAll("[data-callout]")))
      n.classList.toggle("is-selected", n.getAttribute("data-target") === target);
  }

  private bindHover(host: HTMLElement): () => void {
    const over = (e: Event): void => {
      if (!this.hooks.allowed() || (e instanceof PointerEvent && e.pointerType !== "mouse")) return;
      const node = e.target instanceof Element ? e.target.closest(KEYED) : null;
      if (node && host.contains(node)) this.showTip(node);
    };
    const out = (): void => {
      this.tip?.hide();
    };
    host.addEventListener("pointerover", over);
    host.addEventListener("pointerleave", out);
    host.addEventListener("focusin", over);
    host.addEventListener("focusout", out);
    return () => {
      host.removeEventListener("pointerover", over);
      host.removeEventListener("pointerleave", out);
      host.removeEventListener("focusin", over);
      host.removeEventListener("focusout", out);
    };
  }

  /** The tooltip over a part, above its box. */
  private showTip(node: Element): void {
    const box = (node.closest("svg")?.parentElement ?? node).getBoundingClientRect();
    const r = node.getBoundingClientRect();
    this.tip?.show(tipText(node), r.left + r.width / 2 - box.left, r.top - box.top);
  }

  private flashTip(node: Element): void {
    this.showTip(node);
    if (this.tipTimer !== undefined) clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(() => this.tip?.hide(), TAP_TIP_MS);
  }

  private dragHost(host: HTMLElement): DragHost {
    const text = this.host.text();
    return {
      host,
      value: (param) => this.session?.scene.instance.params[param] ?? 0,
      input: (param, value) => {
        this.hooks.input({ [param]: value });
      },
      settle: (param, value) => {
        this.hooks.settle(param, value);
        this.refresh();
      },
      tip: (words, at?: Pt) => {
        if (words === undefined || !at) this.tip?.hide();
        else this.tip?.show(words, at.x, at.y);
      },
      say: (d, value) => `${d.label} = ${text.num(value, d.step > 0 && d.step < 1 ? 2 : 0)}`,
    };
  }
}
