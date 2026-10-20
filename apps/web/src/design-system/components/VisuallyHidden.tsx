import type { ReactNode } from "react";

import "./VisuallyHidden.css";

export interface VisuallyHiddenProps {
  readonly children: ReactNode;
  /** Renders as a live region when set, so screen readers announce changes. */
  readonly live?: "polite" | "assertive";
}

export function VisuallyHidden({ children, live }: VisuallyHiddenProps): ReactNode {
  return (
    <span className="visually-hidden" aria-live={live}>
      {children}
    </span>
  );
}
