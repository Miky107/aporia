import { bindQuantityInput } from "./quantity-input.js";
import { ControlVisibility, controlHint } from "./control-visibility.js";
// The figure's own controls, from scene-runtime `controlsOf`: sliders, steppers and switches, each with a visible label and
// value, plus a calm play button for playable ones. They exist only once the figure is revealed or has no question; until
// then they are hidden, since moving them would draw the answer.
import type { SceneControl } from "@aporia/scene-runtime";

import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";

type Params = Readonly<Record<string, number>>;

export interface ControlsOptions {
  readonly text: Text;
  readonly reducedMotion: boolean;
  readonly precisionOnly?: boolean;
  /** Every intermediate value while the person drags or plays. */
  readonly onInput: (param: string, value: number) => void;
  /** The value the person settled on: one trail step. */
  readonly onSettle: (control: SceneControl, value: number) => void;
}

export interface ControlsView {
  readonly el: HTMLElement;
  /** Shows values set elsewhere (the agent's set, a restored trail). O(controls). */
  sync(params: Params): void;
  /** Shows and enables the controls, or hides and disables them (stopping any play run). O(controls). */
  setAvailable(available: boolean): void;
  setActiveParameters?(parameters: ReadonlySet<string>): void;
  stopPlayback?(): void;
  dispose(): void;
}

interface Built {
  readonly node: HTMLElement;
  sync(value: number): void;
}

/** Frames a play run takes from one end to the other: calm, about four seconds. */
export const PLAY_FRAMES = 48;
const PLAY_MS = 90;

const decimals = (step: number): number => {
  if (!(step > 0)) return 6;
  const [mantissa = "", exponent = "0"] = String(step).split("e");
  return Math.max(0, Math.min(20, (mantissa.split(".")[1]?.length ?? 0) - Number(exponent)));
};

/** The stops a play run visits: the stepper's values, else the range in even steps. O(stops). */
export function playStops(c: SceneControl): number[] {
  if (c.values.length > 0) return [...c.values];
  const n = Math.max(
    2,
    Math.min(PLAY_FRAMES, Math.round((c.max - c.min) / (c.step > 0 ? c.step : 1)) + 1),
  );
  return Array.from({ length: n }, (_, i) => c.min + ((c.max - c.min) * i) / (n - 1));
}

const nameOf = (c: SceneControl): string => (c.label !== "" ? c.label : c.param);

function slider(c: SceneControl, o: ControlsOptions): Built {
  let current = c.init;
  const out = el("output", { class: "ctl-value" });
  const input = el("input", {
    attrs: {
      "data-control-focus": `${c.id}:value`,
      type: o.precisionOnly === true ? "number" : "range",
      min: c.min,
      max: c.max,
      step: c.step > 0 ? c.step : "any",
      "aria-label": nameOf(c),
    },
  });
  const show = (v: number, commit = false): void => {
    current = v;
    if (commit || input.type !== "number" || input.ownerDocument.activeElement !== input)
      input.value = String(v);
    const span = c.max - c.min;
    input.style.setProperty("--fill", `${String(span > 0 ? ((v - c.min) / span) * 100 : 0)}%`);
    out.textContent = o.text.num(v, decimals(c.step));
    input.setAttribute("aria-valuetext", out.textContent);
  };
  bindQuantityInput({ input, control: c, options: o, show, current: () => current });
  show(c.init);
  return {
    node: el("label", { class: "ctl ctl-slider" }, [
      el("span", { class: "ctl-label", text: nameOf(c) }),
      input,
      out,
    ]),
    sync: show,
  };
}

/** "3 / 5": the stop shown and the last one, in the person's number format. O(1). */
export function stopText(c: SceneControl, value: number, text: Text): string {
  const last = c.values[c.values.length - 1] ?? c.max;
  return `${text.num(value, decimals(c.step))} / ${text.num(last, decimals(c.step))}`;
}

/** A compact segmented stepper: ‹ 3 / 5 ›, host-sized buttons at the ends that stop at the first and last stop. */
function stepper(c: SceneControl, o: ControlsOptions): Built {
  let index = Math.max(0, c.values.indexOf(c.init));
  const out = el("output", { class: "ctl-value seg-value", attrs: { "aria-live": "off" } });
  const ends = (): void => {
    minus.disabled = index <= 0;
    plus.disabled = index >= c.values.length - 1;
  };
  const show = (v: number): void => {
    index = Math.max(0, c.values.indexOf(v));
    out.textContent = stopText(c, c.values[index] ?? v, o.text);
    ends();
  };
  const move = (by: number): void => {
    const v = c.values[Math.max(0, Math.min(c.values.length - 1, index + by))] ?? c.init;
    show(v);
    o.onInput(c.param, v);
    o.onSettle(c, v);
  };
  const label = el("span", { class: "ctl-label", text: nameOf(c) });
  const minus = button(
    "‹",
    () => {
      move(-1);
    },
    {
      class: "seg-btn",
      attrs: {
        "aria-label": `${o.text.t("widget.decrease")} ${nameOf(c)}`,
        "data-control-focus": `${c.id}:decrease`,
      },
    },
  );
  const plus = button(
    "›",
    () => {
      move(1);
    },
    {
      class: "seg-btn",
      attrs: {
        "aria-label": `${o.text.t("widget.increase")} ${nameOf(c)}`,
        "data-control-focus": `${c.id}:increase`,
      },
    },
  );
  show(c.init);
  return {
    node: el(
      "div",
      { class: "ctl ctl-stepper", attrs: { role: "group", "aria-label": nameOf(c) } },
      [label, el("span", { class: "seg" }, [minus, out, plus])],
    ),
    sync: show,
  };
}

function toggle(c: SceneControl, o: ControlsOptions): Built {
  const sw = button(
    nameOf(c),
    () => {
      const v = sw.getAttribute("aria-checked") === "true" ? 0 : 1;
      sync(v);
      o.onInput(c.param, v);
      o.onSettle(c, v);
    },
    {
      class: "ctl ctl-toggle",
      attrs: { role: "switch", "data-control-focus": `${c.id}:value` },
    },
  );
  const sync = (v: number): void => {
    sw.setAttribute("aria-checked", String(v === 1));
  };
  sync(c.init);
  return { node: sw, sync };
}

function select(c: SceneControl, o: ControlsOptions): Built {
  const input = el(
    "select",
    { attrs: { "aria-label": nameOf(c), "data-control-focus": `${c.id}:value` } },
    c.values.map((v, index) =>
      el("option", {
        attrs: { value: String(v) },
        text: c.labels?.[index] ?? String(v),
      }),
    ),
  );
  input.value = String(c.init);
  input.addEventListener("change", () => {
    o.onInput(c.param, Number(input.value));
    o.onSettle(c, Number(input.value));
  });
  return {
    node: el("label", { class: "ctl ctl-select" }, [
      el("span", { class: "ctl-label", text: nameOf(c) }),
      input,
    ]),
    sync: (value) => {
      input.value = String(value);
    },
  };
}

const BUILDERS: Readonly<
  Record<SceneControl["kind"], (c: SceneControl, o: ControlsOptions) => Built>
> = { slider, stepper, toggle, select };

/** A play button that walks `c` through its stops; one run at a time per view. */
function player(
  c: SceneControl,
  o: ControlsOptions,
  built: Built,
  stopAll: () => void,
): { node: HTMLButtonElement; stop: () => void } {
  let timer: ReturnType<typeof setInterval> | undefined;
  let last = c.init;
  const btn = button(
    "",
    () => {
      if (timer === undefined) start();
      else {
        stop();
        o.onSettle(c, last);
      }
    },
    { class: "icon-btn ctl-play", attrs: { "data-control-focus": `${c.id}:play` } },
  );
  /** The icon and name of the button: play while stopped, pause while running. */
  const face = (running: boolean): void => {
    const name = o.text.t(running ? "widget.pause" : "widget.play");
    btn.textContent = running ? "❚❚" : "▶";
    btn.setAttribute("aria-label", `${name} ${nameOf(c)}`);
    btn.setAttribute("aria-pressed", String(running));
    btn.title = name;
  };
  const stop = (): void => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    face(false);
  };
  const start = (): void => {
    stopAll();
    const stops = playStops(c);
    let i = 0;
    face(true);
    timer = setInterval(() => {
      const v = stops[i] ?? c.max;
      last = v;
      built.sync(v);
      o.onInput(c.param, v);
      i += 1;
      if (i < stops.length) return;
      stop();
      o.onSettle(c, v);
    }, PLAY_MS);
  };
  face(false);
  return { node: btn, stop };
}

interface Part {
  c: SceneControl;
  built: Built;
  play: HTMLButtonElement | undefined;
  stop: (() => void) | undefined;
}

function processControl(
  p: Part,
  o: ControlsOptions,
  stopAll: () => void,
): { node: HTMLElement; sync(v: number): void } {
  const dots = p.c.values.map((value) =>
    button(
      "●",
      () => {
        stopAll();
        o.onInput(p.c.param, value);
        o.onSettle(p.c, value);
      },
      {
        class: "stage-dot",
        attrs: {
          "aria-label": `${nameOf(p.c)} ${o.text.num(value)}`,
          "data-value": value,
          "data-control-focus": `${p.c.id}:stop:${String(value)}`,
        },
      },
    ),
  );
  const value = el("output", { class: "seg-value ctl-value" });
  const node = el(
    "div",
    { class: "direct-control ctl-stepper", attrs: { role: "group", "aria-label": nameOf(p.c) } },
    [
      el("div", { class: "process-heading" }, [
        el("span", { class: "ctl-label", text: nameOf(p.c) }),
        value,
      ]),
      el("div", { class: "process-actions" }, [p.play, ...dots]),
    ],
  );
  value.textContent = stopText(p.c, p.c.init, o.text);
  dots.forEach((dot) => {
    dot.setAttribute("aria-pressed", String(Number(dot.dataset["value"]) === p.c.init));
  });
  return {
    node,
    sync: (v) => {
      value.textContent = stopText(p.c, v, o.text);
      dots.forEach((dot) => {
        dot.setAttribute("aria-pressed", String(Number(dot.dataset["value"]) === v));
      });
    },
  };
}

function controlParts(
  controls: readonly SceneControl[],
  o: ControlsOptions,
  stops: (() => void)[],
): Part[] {
  const stopAll = (): void => {
    stops.forEach((stop) => {
      stop();
    });
  };
  return controls.map((c) => {
    const built = BUILDERS[c.kind](c, {
      ...o,
      precisionOnly: o.precisionOnly === true || c.precisionOnly === true,
      onInput: (param, value) => {
        stopAll();
        o.onInput(param, value);
      },
    });
    const play = c.playable && !o.reducedMotion ? player(c, o, built, stopAll) : undefined;
    if (play) stops.push(play.stop);
    return { c, built, play: play?.node, stop: play?.stop };
  });
}

function controlsContent(fieldset: HTMLElement, o: ControlsOptions): HTMLElement {
  return o.precisionOnly === true
    ? el("details", { class: "precision-menu" }, [
        el("summary", { text: o.text.t("widget.precise") }),
        fieldset,
      ])
    : fieldset;
}

function processesOf(parts: Part[], o: ControlsOptions, stopAll: () => void) {
  return new Map(
    parts
      .filter((p) => p.c.kind === "stepper" && !p.c.precisionOnly)
      .map((p) => [p.c.param, processControl(p, o, stopAll)]),
  );
}

function interactionHint(o: ControlsOptions): HTMLElement {
  return el("span", {
    class: "interaction-hint",
    text: o.text.t(o.precisionOnly === true ? "widget.directHint" : "widget.manipulateHint"),
  });
}

function groupedControls(
  fieldset: HTMLElement,
  rows: readonly HTMLElement[],
  controls: readonly SceneControl[],
  o: ControlsOptions,
): HTMLElement {
  if (o.precisionOnly || !controls.some((c) => c.precisionOnly))
    return controlsContent(fieldset, o);
  const precise = rows.filter((_, index) => controls[index]?.precisionOnly);
  if (precise.length === rows.length)
    return controlsContent(fieldset, { ...o, precisionOnly: true });
  const fallback = controlsContent(el("div", {}, precise), { ...o, precisionOnly: true });
  fieldset.append(fallback);
  return fieldset;
}

/** Necessary controls live below the drawing; only drag-led figures need a precision disclosure. */
export function controlsView(controls: readonly SceneControl[], o: ControlsOptions): ControlsView {
  const stops: (() => void)[] = [];
  const stopAll = (): void => {
    stops.forEach((stop) => {
      stop();
    });
  };
  const parts = controlParts(controls, o, stops);
  const processes = processesOf(parts, o, stopAll);
  const rows = parts.map(
    (p) =>
      processes.get(p.c.param)?.node ?? el("div", { class: "ctl-row" }, [p.built.node, p.play]),
  );
  const fieldset = el("fieldset", { class: "controls" }, [
    el("legend", { class: "sr", text: o.text.t("widget.controls") }),
    ...rows,
  ]);
  const content = groupedControls(fieldset, rows, controls, o);
  const hint = interactionHint(o);
  const root = el("div", { class: "controls-wrap" }, [hint, content]);
  const visibility = visibilityOf(parts, rows),
    hintState = controlHint(hint);
  let available = false;
  root.hidden = true;
  const refresh = (): void => {
    const shown = available && visibility.visible;
    root.hidden = !shown;
    fieldset.disabled = !shown;
    if (!shown) stopAll();
    hintState.show(shown);
  };
  return {
    el: root,
    stopPlayback: stopAll,
    sync: (params) => {
      visibility.sync(params);
      parts.forEach((p) => {
        const v = params[p.c.param] ?? p.c.init;
        p.built.sync(v);
        processes.get(p.c.param)?.sync(v);
      });
      refresh();
    },
    setAvailable: (next) => {
      available = next;
      refresh();
    },
    setActiveParameters: (parameters) => {
      visibility.setActive(parameters);
      refresh();
    },
    dispose: () => {
      stopAll();
      hintState.dispose();
    },
  };
}

function visibilityOf(parts: readonly Part[], rows: readonly HTMLElement[]): ControlVisibility {
  return new ControlVisibility(
    parts.map((part) => part.c),
    rows,
    (index) => {
      parts[index]?.stop?.();
    },
  );
}
