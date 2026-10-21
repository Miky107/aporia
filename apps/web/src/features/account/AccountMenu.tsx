import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { usePresence } from "../../design-system";
import { t } from "../../i18n/t";
import { AUTH_ROUTES } from "../auth/routes";
import { useAuth } from "../auth/useAuth";
import { isDesktopRuntime } from "../session/api/apiRuntime";
import { ThemeToggle } from "../theme/ThemeToggle";
import "./account-menu.css";
import { accountInitial, accountName } from "./identity";

const PANEL_ID = "account-menu";

/** The account route. Kept here so the menu does not depend on the app's route table. */
export const ACCOUNT_PATH = "/account";

/** The settings route, which the desktop shell opens instead of the account page. */
export const SETTINGS_PATH = "/settings";

/**
 * The avatar at the end of the bar. It opens a small panel with who is signed in, the theme, the account page, the
 * sessions page and sign-out. Escape or a click outside closes it.
 */
export function AccountMenu(): ReactNode {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) {
      toggle.current?.focus();
    }
  }, []);
  useDismiss(open, wrap, close);
  const presence = usePresence(open);
  const name = accountName(user);
  const local = isDesktopRuntime();

  return (
    <div className="account-menu" ref={wrap}>
      <button
        ref={toggle}
        type="button"
        className="account-menu__toggle"
        aria-label={local ? t("desktop.menu.toggle") : t("account.menu.toggle", { name })}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span className="account-avatar" aria-hidden="true">
          {local ? "·" : accountInitial(user)}
        </span>
      </button>
      {presence.mounted && local ? <LocalPanel leaving={presence.leaving} /> : null}
      {presence.mounted && !local ? <AccountPanel leaving={presence.leaving} /> : null}
    </div>
  );
}

/** Desktop: one local learner and no account, so only the theme and the settings page. */
function LocalPanel({ leaving }: { readonly leaving: boolean }): ReactNode {
  return (
    <div
      id={PANEL_ID}
      className="account-menu__panel"
      data-leaving={leaving ? "" : undefined}
      inert={leaving}
    >
      <div className="account-menu__theme">
        <span aria-hidden="true">{t("account.theme.label")}</span>
        <ThemeToggle compact />
      </div>
      <nav className="account-menu__links" aria-label={t("desktop.menu.settings")}>
        <a href={SETTINGS_PATH}>{t("desktop.menu.settings")}</a>
      </nav>
    </div>
  );
}

/** Mounted while open, and for its exit animation after. */
function AccountPanel({ leaving }: { readonly leaving: boolean }): ReactNode {
  const { user, signOut } = useAuth();
  const name = accountName(user);
  return (
    <div
      id={PANEL_ID}
      className="account-menu__panel"
      data-leaving={leaving ? "" : undefined}
      inert={leaving}
    >
      <div className="account-menu__who">
        <span className="account-avatar account-avatar--large" aria-hidden="true">
          {accountInitial(user)}
        </span>
        <span className="account-menu__identity">
          <span className="account-menu__name">{name}</span>
          {user?.displayName ? <span className="account-menu__email">{user.email}</span> : null}
        </span>
      </div>
      <div className="account-menu__theme">
        <span aria-hidden="true">{t("account.theme.label")}</span>
        <ThemeToggle compact />
      </div>
      <nav className="account-menu__links" aria-label={t("account.menu.account")}>
        <a href={ACCOUNT_PATH}>{t("account.menu.account")}</a>
        <a href={AUTH_ROUTES.sessions}>{t("top.sessions")}</a>
      </nav>
      <button
        type="button"
        className="account-menu__signout"
        onClick={() => {
          void signOut();
        }}
      >
        {t("top.signOut")}
      </button>
    </div>
  );
}

function useDismiss(
  open: boolean,
  wrap: RefObject<HTMLDivElement | null>,
  close: (refocus: boolean) => void,
): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        close(true);
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && !wrap.current?.contains(event.target)) {
        close(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, wrap, close]);
}
