import type { InputHTMLAttributes, ReactNode, Ref } from "react";

import { VisuallyHidden } from "./VisuallyHidden";
import "./TextField.css";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "ref"> {
  /** Accessible name. Always rendered, visually hidden when `hideLabel` is set. */
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly inputRef?: Ref<HTMLInputElement>;
}

export function TextField({
  label,
  hideLabel = true,
  inputRef,
  className,
  ...rest
}: TextFieldProps): ReactNode {
  const id = rest.id ?? `field-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <label htmlFor={id} className={["text-field", className].filter(Boolean).join(" ")}>
      {hideLabel ? <VisuallyHidden>{label}</VisuallyHidden> : label}
      <input ref={inputRef} id={id} type="text" className="text-field__input" {...rest} />
    </label>
  );
}
