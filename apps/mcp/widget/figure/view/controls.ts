// The figure's own controls, from scene-runtime `controlsOf`: sliders, steppers and switches, each with a visible label and
// value, plus a calm play button for playable ones. They exist only once the figure is revealed or has no question; until
// then they are hidden, since moving them would draw the answer (docs/UX.md §3–§4).
import type { SceneControl } from "@aporia/scene-runtime";

import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";

type Params = Readonly<Record<string, number>>;

export interface ControlsOptions {
  readonly text: Text;
  readonly reducedMotion: boolean;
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
  const s = String(step);
  return s.includes(".") ? Math.min(4, s.length - s.indexOf(".") - 1) : 0;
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
  const out = el("output", { class: "ctl-value" });
  const input = el("input", {
    attrs: {
      type: "range",
      min: c.min,
      max: c.max,
      step: c.step > 0 ? c.step : "any",
      "aria-label": nameOf(c),
    },
  });
  const show = (v: number): void => {
    input.value = String(v);
    const span = c.max - c.min;
    input.style.setProperty("--fill", `${String(span > 0 ? ((v - c.min) / span) * 100 : 0)}%`);
    out.textContent = o.text.num(v, decimals(c.step));
    input.setAttribute("aria-valuetext", out.textContent);
  };
  input.addEventListener("input", () => {
    show(Number(input.value));
    o.onInput(c.param, Number(input.value));
  });
  input.addEventListener("change", () => {
    o.onSettle(c, Number(input.value));
  });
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
    { class: "seg-btn", attrs: { "aria-label": `${o.text.t("widget.decrease")} ${nameOf(c)}` } },
  );
  const plus = button(
    "›",
    () => {
      move(1);
    },
    { class: "seg-btn", attrs: { "aria-label": `${o.text.t("widget.increase")} ${nameOf(c)}` } },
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
    { class: "ctl ctl-toggle", attrs: { role: "switch" } },
  );
  const sync = (v: number): void => {
    sw.setAttribute("aria-checked", String(v === 1));
  };
  sync(c.init);
  return { node: sw, sync };
}

const BUILDERS: Readonly<
  Record<SceneControl["kind"], (c: SceneControl, o: ControlsOptions) => Built>
> = { slider, stepper, toggle };

/** A play button that walks `c` through its stops; one run at a time per view. */
function player(
  c: SceneControl,
  o: ControlsOptions,
  built: Built,
  stopAll: () => void,
): { node: HTMLButtonElement; stop: () => void } {
  let timer: ReturnType<typeof setInterval> | undefined;
  const btn = button(
    "",
    () => {
      if (timer === undefined) start();
      else stop();
    },
    { class: "icon-btn ctl-play" },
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

/** Builds the controls of a figure. O(controls). */
export function controlsView(controls: readonly SceneControl[], o: ControlsOptions): ControlsView {
  const stops: (() => void)[] = [];
  const stopAll = (): void => {
    stops.forEach((s) => {
      s();
    });
  };
  const parts = controls.map((c) => {
    const built = BUILDERS[c.kind](c, o);
    const play = c.playable && !o.reducedMotion ? player(c, o, built, stopAll) : undefined;
    if (play) stops.push(play.stop);
    return { c, built, row: el("div", { class: "ctl-row" }, [built.node, play?.node]) };
  });
  const fieldset = el("fieldset", { class: "controls" }, [
    el("legend", { class: "sr", text: o.text.t("widget.controls") }),
    ...parts.map((p) => p.row),
  ]);
  const root = el("div", { class: "controls-wrap" }, [fieldset]);
  root.hidden = true;
  return {
    el: root,
    sync: (params) => {
      for (const p of parts) {
        const v = params[p.c.param];
        if (v !== undefined) p.built.sync(v);
      }
    },
    setAvailable: (available) => {
      if (!available) stopAll();
      fieldset.disabled = !available;
      root.hidden = !available || controls.length === 0;
    },
    dispose: stopAll,
  };
}
