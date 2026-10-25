import type { SceneControl } from "@aporia/scene-runtime";
type Params = Readonly<Record<string, number>>;
/** A precision fallback follows its actual gesture; authored quantity controls keep their own visibility condition. */
export class ControlVisibility {
  private active: ReadonlySet<string> | undefined;
  private params: Params = {};
  constructor(
    private readonly controls: readonly SceneControl[],
    private readonly rows: readonly HTMLElement[],
    private readonly onHide?: (index: number) => void,
  ) {}
  sync(params: Params): void {
    this.params = params;
    this.controls.forEach((control, i) => {
      const row = this.rows[i];
      if (!row) return;
      const hidden = rowHidden(control, params, this.active);
      if (hidden) this.onHide?.(i);
      if (hidden && row.contains(row.ownerDocument.activeElement)) {
        const figure = row.closest("figure");
        if (figure) {
          figure.tabIndex = -1;
          figure.focus({ preventScroll: true });
        }
      }
      row.hidden = hidden;
    });
  }
  setActive(parameters: ReadonlySet<string>): void {
    this.active = parameters;
    this.sync(this.params);
  }
  get visible(): boolean {
    return this.rows.some((row) => !row.hidden);
  }
}
function rowHidden(
  control: SceneControl,
  params: Params,
  active: ReadonlySet<string> | undefined,
): boolean {
  const condition = control.visibleAt;
  return (
    (control.precisionOnly === true && active !== undefined && !active.has(control.param)) ||
    (condition !== undefined && !condition.values.includes(params[condition.param] ?? 0))
  );
}
/** Start the one-time hint when controls actually appear, never while their representation is hidden. */
export function controlHint(hint: HTMLElement): { show(visible: boolean): void; dispose(): void } {
  let shown = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  return {
    show: (visible) => {
      if (!visible || shown) return;
      shown = true;
      timer = setTimeout(() => {
        hint.style.visibility = "hidden";
      }, 4500);
    },
    dispose: () => {
      clearTimeout(timer);
    },
  };
}
