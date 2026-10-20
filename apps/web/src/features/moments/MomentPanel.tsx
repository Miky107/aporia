import { useMemo } from "react";
import type { ReactNode } from "react";

import { VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import { MomentStrip } from "./MomentStrip";
import { SceneView } from "./scene/SceneView";
import { changeParam, focusMoment, pinMoment } from "./momentActions";
import { controlParams, latestMoment, selectDisplayedMoment } from "./momentModel";
import { useMomentStore } from "./momentStore";

import type { NumericParams } from "./momentModel";
import { INITIAL_CURSOR } from "./momentPatches";
import { PinButton } from "./PinButton";
import "./moments.css";

const NO_PARAMS: NumericParams = {};

/**
 * Side panel with the displayed figure and the strip of all figures. Each new
 * figure is announced by its title through a polite live region.
 */
export function MomentPanel(): ReactNode {
  const moments = useMomentStore((state) => state.moments);
  const focusedId = useMomentStore((state) => state.focusedId);
  const shown = selectDisplayedMoment(moments, focusedId);
  const shownId = shown?.id ?? "";
  const params = useMomentStore((state) => state.params[shownId]) ?? NO_PARAMS;
  const patchSeq = useMomentStore((state) => (state.cursors[shownId] ?? INITIAL_CURSOR).applied);
  const sceneParams = useMemo(() => controlParams(shown?.userParams, params), [shown?.userParams, params]);
  const pinned = useMomentStore((state) => state.pinned[shownId] === true);
  const latest = latestMoment(moments);

  return (
    <aside className="moment-panel" aria-label={t("panel.label")}>
      {latest ? (
        <VisuallyHidden live="polite">
          {t("panel.announce", { n: latest.figNumber, title: latest.title })}
        </VisuallyHidden>
      ) : null}
      {shown ? (
        <figure className="moment-panel__figure">
          <SceneView
            momentId={shown.id}
            patchSeq={patchSeq}
            spec={shown.spec}
            params={sceneParams}
            onParamChange={(param, value) => {
              changeParam({ momentId: shown.id, param, value });
            }}
          />
          <figcaption className="moment-panel__caption">
            {t("moment.reference", { n: shown.figNumber, title: shown.title })}
          </figcaption>
          <PinButton
            figNumber={shown.figNumber}
            pinned={pinned}
            onPin={() => {
              pinMoment(shown.id);
            }}
          />
        </figure>
      ) : (
        <p className="moment-panel__empty">{t("panel.empty")}</p>
      )}
      <MomentStrip
        moments={moments}
        displayedId={shown?.id ?? null}
        onSelect={focusMoment}
      />
    </aside>
  );
}
