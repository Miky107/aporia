import { useId } from "react";
import type { ReactNode } from "react";

import type { SceneSpec } from "../../session/contracts";

type Control = NonNullable<SceneSpec["control"]>;

export interface SceneControlProps {
  readonly control: Control;
  /** Current value; the control's lower bound when the learner has not moved it. */
  readonly value: number;
  readonly onChange: (param: string, value: number) => void;
}

const DEFAULT_RANGE: readonly [number, number] = [0, 1];
const DEFAULT_STEPS = 100;

export const controlStart = (control: Control): number => (control.range ?? DEFAULT_RANGE)[0];

/** The single slider bound to `spec.control`. Other control types are not drawn yet. */
export function SceneControl({ control, value, onChange }: SceneControlProps): ReactNode {
  const id = useId();
  if (control.type !== "slider") {
    return null;
  }
  const [min, max] = control.range ?? DEFAULT_RANGE;
  return (
    <div className="scene-control">
      <label className="scene-control__label" htmlFor={id}>
        {control.label}
      </label>
      <input
        id={id}
        className="scene-control__input"
        type="range"
        min={min}
        max={max}
        step={control.step ?? (max - min) / DEFAULT_STEPS}
        value={value}
        onChange={(event) => {
          onChange(control.param, event.currentTarget.valueAsNumber);
        }}
      />
      <output className="scene-control__value" htmlFor={id}>
        {value}
        {control.unit ?? ""}
      </output>
    </div>
  );
}
