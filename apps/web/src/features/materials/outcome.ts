import { t } from "../../i18n/t";
import type { MaterialView } from "./api/types";

/** What became of one upload or import. */
export type AddOutcome =
  | { readonly kind: "created" | "duplicate"; readonly material: MaterialView }
  | { readonly kind: "rejected"; readonly text: string }
  | { readonly kind: "cancelled" };

export function outcomeText(outcome: AddOutcome): string {
  switch (outcome.kind) {
    case "created":
      return t("materials.add.created", { name: outcome.material.title });
    case "duplicate":
      return t("materials.add.duplicate", { name: outcome.material.title });
    case "rejected":
      return outcome.text;
    case "cancelled":
      return t("materials.add.cancelled");
  }
}
