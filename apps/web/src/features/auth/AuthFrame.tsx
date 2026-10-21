import type { ReactNode } from "react";

import { BrandMark } from "../../design-system/icons";
import { t } from "../../i18n/t";
import { BrandOrbit } from "./BrandOrbit";
import { HOME_PATH } from "./routes";
import "./auth.css";

export interface AuthFrameProps {
  readonly title: string;
  /** One quiet sentence under the heading: what this step does, never a pitch. */
  readonly lead?: string;
  readonly children: ReactNode;
  /** The way out of this page (sign up, back to sign in), set apart under a hairline. */
  readonly footer?: ReactNode;
}

/** The wordmark, linking home. Shared by the signed-out and account layouts. */
export function BrandLink(): ReactNode {
  return (
    <a className="auth-brand__link" href={HOME_PATH}>
      <BrandMark />
      <span>{t("top.brand")}</span>
    </a>
  );
}

/**
 * Layout of the signed-out pages. On wide screens the brand and one line about Aporia fill the left half and the
 * page's task sits on the right; on narrow screens the brand shrinks to a header above the task.
 */
export function AuthFrame({ title, lead, children, footer }: AuthFrameProps): ReactNode {
  return (
    <div className="auth">
      <header className="auth-brand">
        <BrandLink />
        <div className="auth-brand__copy">
          <p className="auth-brand__line">{t("auth.frame.line")}</p>
          <p className="auth-brand__definition">{t("auth.frame.definition")}</p>
        </div>
        <BrandOrbit />
      </header>
      <main className="auth-main">
        <section className="auth-panel" aria-labelledby="auth-title">
          <h1 id="auth-title" className="auth-panel__title">
            {title}
          </h1>
          {lead === undefined ? null : <p className="auth-panel__lead">{lead}</p>}
          <div className="auth-panel__body">{children}</div>
          {footer === undefined ? null : <footer className="auth-panel__footer">{footer}</footer>}
        </section>
      </main>
    </div>
  );
}
