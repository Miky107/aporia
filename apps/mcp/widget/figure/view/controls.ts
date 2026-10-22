// The figure's controls, from scene-runtime `controlsOf`: sliders, steppers and switches, each with a visible label and
// value, plus a calm play button for playable ones. Locked (disabled, with the reason) until the figure reveals.
import type { SceneControl } from "@aporia/scene-runtime";

import type { MessageKey, Text } from "../../shared/i18n.js";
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
  /** Shows values set elsewhere (tour, restored trail). O(controls). */
  sync(params: Params): void;
  /** Disables the controls; `reason` shows under them while they are locked. O(controls). */
  setLocked(locked: boolean, reason: MessageKey | undefined): void;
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

function stepper(c: SceneControl, o: ControlsOptions): Built {
  let index = Math.max(0, c.values.indexOf(c.init));
  const out = el("output", { class: "ctl-value", attrs: { "aria-live": "off" } });
  const show = (v: number): void => {
    index = Math.max(0, c.values.indexOf(v));
    out.textContent = o.text.num(c.values[index] ?? v, decimals(c.step));
  };
  const move = (by: number): void => {
    const v = c.values[Math.max(0, Math.min(c.values.length - 1, index + by))] ?? c.init;
    show(v);
    o.onInput(c.param, v);
    o.onSettle(c, v);
  };
  show(c.init);
  const label = el("span", { class: "ctl-label", text: nameOf(c) });
  const minus = button(
    "−",
    () => {
      move(-1);
    },
    { attrs: { "aria-label": `${o.text.t("widget.decrease")} ${nameOf(c)}` } },
  );
  const plus = button(
    "+",
    () => {
      move(1);
    },
    { attrs: { "aria-label": `${o.text.t("widget.increase")} ${nameOf(c)}` } },
  );
  return {
    node: el(
      "div",
      { class: "ctl ctl-stepper", attrs: { role: "group", "aria-label": nameOf(c) } },
      [label, minus, out, plus],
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
    o.text.t("widget.play"),
    () => {
      if (timer === undefined) start();
      else stop();
    },
    { class: "quiet ctl-play" },
  );
  const stop = (): void => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    btn.textContent = o.text.t("widget.play");
  };
  const start = (): void => {
    stopAll();
    const stops = playStops(c);
    let i = 0;
    btn.textContent = o.text.t("widget.pause");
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
  btn.setAttribute("aria-label", `${o.text.t("widget.play")} ${nameOf(c)}`);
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
  const hint = el("p", { class: "ctl-hint muted" });
  const root = el("div", { class: "controls-wrap" }, [fieldset, hint]);
  root.hidden = controls.length === 0;
  return {
    el: root,
    sync: (params) => {
      for (const p of parts) {
        const v = params[p.c.param];
        if (v !== undefined) p.built.sync(v);
      }
    },
    setLocked: (locked, reason) => {
      if (locked) stopAll();
      fieldset.disabled = locked;
      hint.textContent = reason === undefined ? "" : o.text.t(reason);
      hint.hidden = !locked || reason === undefined;
    },
    dispose: stopAll,
  };
}
