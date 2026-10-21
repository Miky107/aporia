import type { ReactNode } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { BrandLink } from "../auth/AuthFrame";
import { BrandOrbit } from "../auth/BrandOrbit";
import { AUTH_ROUTES } from "../auth/routes";
import "./landing.css";

interface Step {
  readonly title: MessageKey;
  readonly body: MessageKey;
}

const STEPS: readonly Step[] = [
  { title: "landing.how.0.title", body: "landing.how.0.body" },
  { title: "landing.how.1.title", body: "landing.how.1.body" },
  { title: "landing.how.2.title", body: "landing.how.2.body" },
  { title: "landing.how.3.title", body: "landing.how.3.body" },
];

/** The two ways in. The primary one creates an account; signing in stays one quiet step away. */
function Calls(): ReactNode {
  return (
    <div className="landing-calls">
      <a className="button button--primary landing-cta" href={AUTH_ROUTES.signup}>
        {t("landing.signUp")}
      </a>
      <a className="button button--ghost landing-cta landing-cta--quiet" href={AUTH_ROUTES.login}>
        {t("landing.signIn")}
      </a>
    </div>
  );
}

function Hero(): ReactNode {
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-hero__copy">
        <p className="landing-eyebrow">{t("landing.eyebrow")}</p>
        <h1 id="landing-title" className="landing-hero__title">
          {t("landing.title")}
        </h1>
        <p className="landing-hero__lead">{t("landing.lead")}</p>
        <Calls />
      </div>
      <div className="landing-hero__figure">
        <BrandOrbit />
      </div>
    </section>
  );
}

function HowItGoes(): ReactNode {
  return (
    <section className="landing-section" aria-labelledby="landing-how">
      <h2 id="landing-how" className="landing-section__title">
        {t("landing.how.title")}
      </h2>
      <ol className="landing-steps">
        {STEPS.map((step, index) => (
          <li key={step.title} className="landing-step">
            <span className="landing-step__index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="landing-step__title">{t(step.title)}</h3>
            <p className="landing-step__body">{t(step.body)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The signed-out home page at `/`: what Aporia is, how a conversation goes, and the ways in. Signed-in people never
 * see it; the gate shows the conversation instead.
 */
export function LandingPage(): ReactNode {
  return (
    <div className="landing">
      <header className="landing-top">
        <BrandLink />
        <nav className="landing-top__nav" aria-label={t("landing.nav.label")}>
          <a className="landing-top__link" href={AUTH_ROUTES.login}>
            {t("landing.signIn")}
          </a>
          <a className="button button--primary landing-top__cta" href={AUTH_ROUTES.signup}>
            {t("landing.signUp")}
          </a>
        </nav>
      </header>
      <main className="landing-main">
        <Hero />
        <HowItGoes />
        <section className="landing-section landing-yours" aria-labelledby="landing-yours">
          <h2 id="landing-yours" className="landing-section__title">
            {t("landing.yours.title")}
          </h2>
          <p className="landing-section__body">{t("landing.yours.body")}</p>
        </section>
        <section className="landing-closing" aria-labelledby="landing-closing">
          <h2 id="landing-closing" className="landing-closing__title">
            {t("landing.closing.title")}
          </h2>
          <p className="landing-section__body">{t("landing.closing.body")}</p>
          <Calls />
        </section>
      </main>
      <footer className="landing-foot">
        <p>{t("auth.frame.definition")}</p>
      </footer>
    </div>
  );
}
