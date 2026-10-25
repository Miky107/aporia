import type { Localization } from "../../../src/shared/types.js";
import { textFor, type Text, type MessageKey } from "../../shared/i18n.js";
import { liveText, type LiveText } from "../../shared/live-text.js";
import type { Diag } from "./diag.js";

function missingReporter(diag: Diag | undefined, locale: () => string, ready: () => boolean) {
  const sent = new Set<string>();
  return (key: MessageKey): void => {
    if (!ready()) return;
    const detail = `${locale()}:${key}`;
    if (sent.has(detail)) return;
    sent.add(detail);
    diag?.("missing-translation", detail);
  };
}
/** Record only keys actually used by an authored figure, never loading placeholders or a whole catalog. */
export function monitoredLiveText(
  localization: Localization,
  diag: Diag | undefined,
  ready: () => boolean,
): LiveText {
  const text: LiveText = liveText(
    localization,
    missingReporter(diag, () => text.locale, ready),
  );
  return text;
}
export function monitoredText(localization: Localization, diag?: Diag): Text {
  return textFor(
    localization,
    missingReporter(
      diag,
      () => localization.locale,
      () => true,
    ),
  );
}
