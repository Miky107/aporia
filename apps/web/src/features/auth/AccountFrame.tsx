import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { BrandLink } from "./AuthFrame";
import { HOME_PATH } from "./routes";
import "./account.css";

export interface AccountFrameProps {
  readonly title: string;
  readonly lead?: string;
  readonly children: ReactNode;
}

/** Layout of the signed-in account pages: a slim brand bar with the way back, then one reading column. */
export function AccountFrame({ title, lead, children }: AccountFrameProps): ReactNode {
  return (
    <div className="account">
      <header className="account__bar">
        <BrandLink />
        <a className="account__back" href={HOME_PATH}>
          {t("auth.sessions.back")}
        </a>
      </header>
      <main className="account__main">
        <h1 id="account-title" className="account__title">
          {title}
        </h1>
        {lead === undefined ? null : <p className="account__lead">{lead}</p>}
        {children}
      </main>
    </div>
  );
}
