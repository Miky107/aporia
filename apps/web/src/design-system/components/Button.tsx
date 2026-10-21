import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

import "./Button.css";

export type ButtonVariant = "primary" | "ghost" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly children: ReactNode;
  readonly ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = "ghost",
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps): ReactNode {
  const classes = ["button", `button--${variant}`, className].filter(Boolean).join(" ");
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
