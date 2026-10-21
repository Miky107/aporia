import type { ReactNode } from "react";

/**
 * The brand mark grown into a quiet figure: a core, hairline rings and one point that circles it slowly. Decorative
 * only; hidden from assistive tech, and still under reduced motion.
 */
export function BrandOrbit(): ReactNode {
  return (
    <svg className="auth-orbit" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
      <circle className="auth-orbit__ring" cx="200" cy="200" r="70" />
      <circle className="auth-orbit__ring" cx="200" cy="200" r="120" />
      <circle className="auth-orbit__ring auth-orbit__ring--dashed" cx="200" cy="200" r="165" />
      <circle className="auth-orbit__ring auth-orbit__ring--faint" cx="200" cy="200" r="196" />
      <circle className="auth-orbit__halo" cx="200" cy="200" r="34" />
      <circle className="auth-orbit__core" cx="200" cy="200" r="13" />
      <g className="auth-orbit__spin">
        <circle className="auth-orbit__moon" cx="200" cy="35" r="5" />
      </g>
      <g className="auth-orbit__spin auth-orbit__spin--slow">
        <circle className="auth-orbit__moon auth-orbit__moon--dim" cx="320" cy="200" r="3" />
      </g>
    </svg>
  );
}
