import { useEffect, useState } from "react";

import { figureControls } from "../moments/scene/runtime-adapter";
import type { SceneControl } from "../moments/scene/runtime-adapter";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * O(primitives + callouts) The number of the callout that names `focus` (a piece of an assembly), as the figure draws
 * it: callouts are numbered in order from 1. Undefined when the focus is a whole primitive or no callout names it.
 */
export function calloutNumberFor(spec: unknown, focus: string): number | undefined {
  if (focus === "" || !isRecord(spec) || !Array.isArray(spec["primitives"])) return undefined;
  for (const primitive of spec["primitives"]) {
    const callouts =
      isRecord(primitive) && primitive["type"] === "assembly" ? primitive["callouts"] : undefined;
    if (!Array.isArray(callouts)) continue;
    const at = callouts.findIndex((c) => isRecord(c) && c["target"] === focus);
    if (at >= 0) return at + 1;
  }
  return undefined;
}

/** O(controls) The control a stage card reads its value from: the first slider, else the first stepper. */
export function primaryControl(spec: unknown): SceneControl | undefined {
  const controls = figureControls(spec);
  return controls.find((c) => c.kind === "slider") ?? controls.find((c) => c.kind === "stepper");
}

/** O(1) CSS that lights the focused piece and its callout; empty when nothing is focused. Ids are quoted for CSS. */
export function focusCss(focus: string): string {
  if (focus === "") return "";
  const id = focus.replace(/["\\]/g, "\\$&");
  return [
    `.fig [data-piece="${id}"]{filter:drop-shadow(0 0 3px var(--color-accent));opacity:1!important}`,
    `.fig [data-target="${id}"] circle{fill:var(--color-accent)}`,
    `.fig [data-target="${id}"] polyline{stroke:var(--color-accent);stroke-opacity:1}`,
  ].join("");
}

/**
 * The states the drawing reads out (callouts whose text follows the params, such as "ligament slack"), re-read after
 * every repaint `revision` marks. Never bare param values: only text the composer wrote for a state.
 */
export function useReadouts(
  element: { readonly current: HTMLElement | null },
  revision: unknown,
): readonly string[] {
  const [readouts, setReadouts] = useState<readonly string[]>([]);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const nodes = element.current?.querySelectorAll("[data-readout]") ?? [];
      const next = [...nodes]
        .map((n) => n.getAttribute("data-readout") ?? "")
        .filter((s) => s !== "");
      setReadouts((prev) =>
        prev.length === next.length && prev.every((s, i) => s === next[i]) ? prev : next,
      );
    });
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [element, revision]);
  return readouts;
}
