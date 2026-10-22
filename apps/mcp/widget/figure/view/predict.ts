// Predicting on the figure (docs/UX.md §5): one small control per `expects.kind`. Nothing here is free text; answers in
// words go to the host's composer. Each change becomes a draft with a literal label; Commit (actions.ts) sends it.
import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";
import { sealElement } from "../../shared/seal.js";
import type { Affordance, AffordanceOption, PredictUi } from "../predict/affordance.js";
import {
  choiceDraft,
  directionDraft,
  orderDraft,
  sketchDraft,
  spanDraft,
  valueDraft,
  type Direction,
} from "../predict/draft.js";
import type { Draft } from "../state/machine.js";
import { sketchPad } from "./sketch.js";

export interface PredictOptions {
  readonly text: Text;
  readonly affordance: Affordance;
  /** The stage's overlay, where a shape is drawn. */
  readonly overlay: HTMLElement;
  readonly onDraft: (draft: Draft | undefined) => void;
  /** The value being predicted, drawn on the figure when the scene has a `prediction` param. */
  readonly onPreview: (value: number) => void;
}

export interface PredictView {
  readonly el: HTMLElement;
  /** Elements of the figure the person may tap; undefined when the prediction is not made by tapping. */
  readonly targets: readonly string[] | undefined;
  /** A tap on the figure (choice, span); returns the ids now selected. */
  tap(id: string, label: string): readonly string[];
  dispose(): void;
}

interface Part {
  readonly node: HTMLElement;
  readonly targets?: readonly string[];
  tap?(id: string, label: string): readonly string[];
  dispose?(): void;
}

type Emit = (draft: Draft | undefined) => void;

const pressed = (
  buttons: readonly HTMLButtonElement[],
  on: HTMLButtonElement | undefined,
): void => {
  buttons.forEach((b) => {
    b.setAttribute("aria-pressed", String(b === on));
  });
};

const decimals = (step: number): number =>
  Number.isInteger(step) ? 0 : Math.min(4, String(step).split(".")[1]?.length ?? 2);

function valuePart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  const [lo, hi] = a.range ?? [0, 10];
  const step = a.step ?? (hi - lo) / 20;
  const out = el("output", { class: "ctl-value" });
  const input = el("input", {
    attrs: {
      type: "range",
      min: lo,
      max: hi,
      step,
      "aria-label": o.text.t("widget.yourPrediction"),
    },
  });
  const set = (v: number, touched: boolean): void => {
    const value = Math.max(lo, Math.min(hi, Math.round(v / step) * step));
    input.value = String(value);
    out.textContent = `${o.text.num(value, decimals(step))}${a.unit ? ` ${a.unit}` : ""}`;
    input.setAttribute("aria-valuetext", out.textContent);
    if (!touched) return;
    o.onPreview(value);
    emit(valueDraft(a, value));
  };
  input.addEventListener("input", () => {
    set(Number(input.value), true);
  });
  set(a.init ?? (lo + hi) / 2, false);
  const minus = button(
    "−",
    () => {
      set(Number(input.value) - step, true);
    },
    { attrs: { "aria-label": o.text.t("widget.decrease") } },
  );
  const plus = button(
    "+",
    () => {
      set(Number(input.value) + step, true);
    },
    { attrs: { "aria-label": o.text.t("widget.increase") } },
  );
  return { node: el("div", { class: "predict-value" }, [minus, input, plus, out]) };
}

function directionPart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  const directions: readonly Direction[] = ["up", "down", "same"];
  const buttons = directions.map((d) =>
    button(
      directionDraft(a, d, o.text.t).label,
      () => {
        pressed(buttons, buttons[directions.indexOf(d)]);
        emit(directionDraft(a, d, o.text.t));
      },
      { class: "seg-btn", attrs: { "aria-pressed": "false" } },
    ),
  );
  return {
    node: el(
      "div",
      { class: "seg", attrs: { role: "group", "aria-label": o.text.t("widget.yourPrediction") } },
      buttons,
    ),
  };
}

function orderPart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  let items: AffordanceOption[] = [...(a.options ?? [])];
  const list = el("ol", { class: "predict-order" });
  const move = (i: number, by: number): void => {
    const j = i + by;
    const [a1, b1] = [items[i], items[j]];
    if (!a1 || !b1) return;
    items = items.map((it, k) => (k === i ? b1 : k === j ? a1 : it));
    render();
    (list.children[j]?.querySelector(by < 0 ? ".up" : ".down") as HTMLElement | null)?.focus();
    emit(
      orderDraft(
        a,
        items.map((it) => it.id),
      ),
    );
  };
  const row = (it: AffordanceOption, i: number): HTMLElement =>
    el("li", {}, [
      el("span", { class: "order-label", text: it.label }),
      button(
        "↑",
        () => {
          move(i, -1);
        },
        {
          class: "quiet up",
          attrs: { "aria-label": `${o.text.t("widget.moveUp")}: ${it.label}`, disabled: i === 0 },
        },
      ),
      button(
        "↓",
        () => {
          move(i, 1);
        },
        {
          class: "quiet down",
          attrs: {
            "aria-label": `${o.text.t("widget.moveDown")}: ${it.label}`,
            disabled: i === items.length - 1,
          },
        },
      ),
    ]);
  const render = (): void => {
    list.replaceChildren(...items.map(row));
  };
  render();
  emit(
    orderDraft(
      a,
      items.map((it) => it.id),
    ),
  );
  return { node: list };
}

function choicePart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  const options = a.options ?? [];
  let chosen: string | undefined;
  const choose = (id: string, label?: string): readonly string[] => {
    chosen = id;
    pressed(buttons, buttons[options.findIndex((opt) => opt.id === id)]);
    emit(choiceDraft(a, id, options.some((opt) => opt.id === id) ? undefined : label));
    return [id];
  };
  const buttons = options.map((opt) =>
    button(opt.label, () => choose(opt.id), {
      class: "seg-btn",
      attrs: { "aria-pressed": "false" },
    }),
  );
  const allowed = (id: string): boolean =>
    (a.targets ?? []).length === 0 ||
    (a.targets ?? []).includes(id) ||
    options.some((opt) => opt.id === id);
  return {
    node: el(
      "div",
      { class: "seg", attrs: { role: "group", "aria-label": o.text.t("widget.yourPrediction") } },
      buttons,
    ),
    targets: a.targets ?? [],
    tap: (id, label) => (allowed(id) ? choose(id, label) : chosen === undefined ? [] : [chosen]),
  };
}

function spanPart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  const marked = new Map<string, string>();
  const list = el("p", { class: "predict-span muted" });
  const sync = (): readonly string[] => {
    list.textContent = [...marked.values()].join(", ");
    emit(spanDraft(a, [...marked.keys()], [...marked.values()]));
    return [...marked.keys()];
  };
  const targets = a.targets ?? [];
  const clear = button(
    o.text.t("widget.clear"),
    () => {
      marked.clear();
      sync();
    },
    { class: "quiet" },
  );
  return {
    node: el("div", { class: "predict-spans" }, [list, clear]),
    targets,
    tap: (id, label) => {
      if (targets.length > 0 && !targets.includes(id)) return [...marked.keys()];
      if (marked.has(id)) marked.delete(id);
      else marked.set(id, label);
      return sync();
    },
  };
}

function sketchPart(a: Affordance, o: PredictOptions, emit: Emit): Part {
  const pad = sketchPad(o.overlay, o.text.t("widget.hint.sketch"), (points) => {
    emit(sketchDraft(a, points, o.text.t));
  });
  return {
    node: el("div", {}, [
      button(
        o.text.t("widget.clear"),
        () => {
          pad.clear();
        },
        { class: "quiet" },
      ),
    ]),
    dispose: () => {
      pad.dispose();
    },
  };
}

const PARTS: Readonly<Record<PredictUi, (a: Affordance, o: PredictOptions, emit: Emit) => Part>> = {
  value: valuePart,
  direction: directionPart,
  order: orderPart,
  choice: choicePart,
  span: spanPart,
  sketch: sketchPart,
  chat: () => ({ node: el("div") }),
};

const hintOf = (ui: PredictUi, text: Text): string =>
  ui === "chat" ? text.t("widget.chatHint") : text.t(`widget.hint.${ui}`);

/** The prediction control for an affordance, with its hint and the draft shown back with its seal. O(options). */
export function predictView(o: PredictOptions): PredictView {
  const label = el("span", { class: "draft-label" });
  const draftLine = el("p", { class: "predict-draft" }, [
    label,
    " ",
    sealElement(o.text.t, "person-figure"),
  ]);
  draftLine.hidden = true;
  const emit: Emit = (draft) => {
    label.textContent = draft?.label ?? "";
    draftLine.hidden = draft === undefined;
    o.onDraft(draft);
  };
  const part = PARTS[o.affordance.ui](o.affordance, o, emit);
  const hint = el("p", { class: "predict-hint muted", text: hintOf(o.affordance.ui, o.text) });
  return {
    el: el(
      "section",
      {
        class: `predict predict-${o.affordance.ui}`,
        attrs: { "aria-label": o.text.t("widget.yourPrediction") },
      },
      [hint, part.node, draftLine],
    ),
    targets: part.targets,
    tap: (id, lbl) => part.tap?.(id, lbl) ?? [],
    dispose: () => part.dispose?.(),
  };
}
