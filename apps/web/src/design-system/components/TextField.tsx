import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { useId } from "react";

import "./VisuallyHidden.css";
import "./TextField.css";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "ref"> {
  /** Accessible name. Always rendered, visually hidden when `hideLabel` is set. */
  readonly label: string;
  readonly hideLabel?: boolean;
  /** One quiet line under the field (a rule, a format). Linked to the input with aria-describedby. */
  readonly hint?: string;
  /** A control inside the end of the field, such as a show-password toggle. Sits outside the label. */
  readonly trailing?: ReactNode;
  readonly inputRef?: Ref<HTMLInputElement>;
}

function joinIds(...ids: readonly (string | undefined)[]): string | undefined {
  const joined = ids.filter(Boolean).join(" ");
  return joined === "" ? undefined : joined;
}

/**
 * A labelled single-line input. The label sits above a bordered field; `hideLabel` keeps the name for assistive tech
 * only. The field carries its own border, background and focus ring, so it reads as a place to type in any layout.
 */
export function TextField({
  label,
  hideLabel = true,
  hint,
  trailing,
  inputRef,
  className,
  ...rest
}: TextFieldProps): ReactNode {
  const generated = useId();
  const id = rest.id ?? `field${generated}`;
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  const classes = ["text-field", trailing === undefined ? null : "text-field--trailing", className];
  return (
    <div className={classes.filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "visually-hidden" : "text-field__label"}>
        {label}
      </label>
      <div className="text-field__control">
        <input
          ref={inputRef}
          type="text"
          className="text-field__input"
          {...rest}
          id={id}
          aria-describedby={joinIds(hintId, rest["aria-describedby"])}
        />
        {trailing === undefined ? null : <span className="text-field__trailing">{trailing}</span>}
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-field__hint">
          {hint}
        </p>
      )}
    </div>
  );
}
