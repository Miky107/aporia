import type { ReactNode } from "react";

const STROKE_ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;

/** The product mark: a ring with a verdigris centre. Decorative; the brand name is text. */
export function BrandMark(): ReactNode {
  return (
    <svg className="brand-mark" viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="11" cy="11" r="3.5" fill="var(--color-accent)" />
    </svg>
  );
}

export function MapIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <circle cx="5" cy="6" r="2" />
      <circle cx="19" cy="6" r="2" />
      <circle cx="12" cy="18" r="2" />
      <path d="M7 6h10M6.5 7.5l4.5 9M17.5 7.5l-4.5 9" />
    </svg>
  );
}

export function MoreIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <circle cx="5" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="19" cy="12" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function SendIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

export function MicIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function ChevronIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Asking from a figure: a branch that leaves the main line. */
export function AskIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <path d="M6 4v8a4 4 0 0 0 4 4h8M14 12l4 4-4 4" />
    </svg>
  );
}

/** A link back to an earlier figure. */
export function BackIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <path d="M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}

export function PinIcon(): ReactNode {
  return (
    <svg {...STROKE_ICON}>
      <path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7" />
    </svg>
  );
}
