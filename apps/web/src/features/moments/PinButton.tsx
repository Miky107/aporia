import type { ReactNode } from "react";

import { Button } from "../../design-system";
import { t } from "../../i18n/t";

export interface PinButtonProps {
  readonly figNumber: number;
  readonly pinned: boolean;
  readonly onPin: () => void;
}

/** Pins the displayed figure (ADR-018); once pinned it only reports the state. */
export function PinButton({ figNumber, pinned, onPin }: PinButtonProps): ReactNode {
  return (
    <Button variant="ghost" aria-pressed={pinned} disabled={pinned} onClick={onPin}>
      {t(pinned ? "moment.pinned" : "moment.pin", { n: figNumber })}
    </Button>
  );
}
