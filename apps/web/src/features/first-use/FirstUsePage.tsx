import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import "./first-use.css";

export { ExamplePrompts } from "./ExamplePrompts";

/**
 * The empty conversation: one question to start with. The composer sits right under it and the example prompts
 * under the composer (see ConversationPane), so the first thing to do is also the closest.
 */
export function FirstUsePage(): ReactNode {
  return (
    <section className="first-use" aria-labelledby="first-use-title">
      <h1 id="first-use-title" className="first-use__title">
        {t("app.name")}
      </h1>
      <p className="first-use__lead">{t("first.lead")}</p>
    </section>
  );
}
