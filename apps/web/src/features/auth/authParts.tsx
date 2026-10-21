import type { ReactNode } from "react";

export interface AuthAlertProps {
  readonly message: string;
  /** A way to act on the failure, such as resending a link. Rendered under the message. */
  readonly children?: ReactNode;
}

/** A failure the learner must see and act on. Announced as an alert when it appears. */
export function AuthAlert({ message, children }: AuthAlertProps): ReactNode {
  return (
    <div className="auth-note auth-note--alert">
      <p role="alert">{message}</p>
      {children}
    </div>
  );
}

export interface AuthNoticeProps {
  readonly message: string;
}

/** A completed step (link sent, password saved). Announced politely as a status. */
export function AuthNotice({ message }: AuthNoticeProps): ReactNode {
  return (
    <div className="auth-note auth-note--done">
      <svg className="auth-note__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="8.25" />
        <path d="M6.5 10.2l2.4 2.4 4.6-4.9" />
      </svg>
      <p role="status">{message}</p>
    </div>
  );
}

export interface AuthLinkButtonProps {
  readonly href: string;
  readonly children: ReactNode;
}

/** The one next step after a finished flow, as a link that looks like the primary button. */
export function AuthLinkButton({ href, children }: AuthLinkButtonProps): ReactNode {
  return (
    <a className="button button--primary auth-cta" href={href}>
      {children}
    </a>
  );
}
