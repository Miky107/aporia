import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import type { ModelTier, ProviderConnection, ProviderModels, TierChoice } from "./api";
import { exampleModel, TIERS } from "./providers";

type Drafts = Readonly<Record<ModelTier, string>>;
type SaveState = "idle" | "saving" | "saved" | "failed";

interface TierFieldProps {
  readonly item: ProviderConnection;
  readonly tier: ModelTier;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function CatalogSelect({ item, tier, value, onChange }: TierFieldProps): ReactNode {
  const choice: TierChoice = item.tiers[tier];
  const id = `models-${item.provider}-${tier}`;
  return (
    <div className="text-field">
      <label htmlFor={id} className="text-field__label">
        {t(`models.tier.${tier}`)}
      </label>
      <select
        id={id}
        className="text-field__input models-select"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value="">
          {choice.default === null
            ? t("models.tier.none")
            : t("models.tier.default", { model: choice.default })}
        </option>
        {choice.options.map((model) => (
          <option key={model} value={model}>
            {model}
          </option>
        ))}
      </select>
    </div>
  );
}

function TierField(props: TierFieldProps): ReactNode {
  const choice = props.item.tiers[props.tier];
  if (!choice.freeText) {
    return <CatalogSelect {...props} />;
  }
  return (
    <TextField
      label={t(`models.tier.${props.tier}`)}
      hideLabel={false}
      value={props.value}
      placeholder={t("models.tier.placeholder", {
        example: exampleModel(choice),
      })}
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
    />
  );
}

const draftsOf = (item: ProviderConnection): Drafts => ({
  economy: item.tiers.economy.selected ?? "",
  intermediate: item.tiers.intermediate.selected ?? "",
  advanced: item.tiers.advanced.selected ?? "",
});

/** An empty draft clears the pick, so the tier falls back to its default (or goes unused on a free-text endpoint). */
function modelsOf(drafts: Drafts): ProviderModels {
  const pick = (tier: ModelTier): string | null =>
    drafts[tier].trim() === "" ? null : drafts[tier].trim();
  return {
    economy: pick("economy"),
    intermediate: pick("intermediate"),
    advanced: pick("advanced"),
  };
}

/** Free-text endpoints have no defaults: until one tier names a model, sessions cannot run on this connection. */
const needsModel = (item: ProviderConnection, drafts: Drafts): boolean =>
  TIERS.every((tier) => item.tiers[tier].default === null && drafts[tier].trim() === "");

function SaveNote({ state }: { readonly state: SaveState }): ReactNode {
  if (state === "saved") {
    return (
      <p className="privacy-status" role="status">
        {t("models.tiers.saved")}
      </p>
    );
  }
  return state === "failed" ? (
    <p className="privacy-notice" role="alert">
      {t("models.tiers.saveFailed")}
    </p>
  ) : null;
}

export interface TierPickerProps {
  readonly item: ProviderConnection;
  readonly onSave: (models: ProviderModels) => Promise<boolean>;
}

/** One model per tier. Catalog providers offer the models.yaml choices; endpoints take any model id. */
export function TierPicker({ item, onSave }: TierPickerProps): ReactNode {
  const [drafts, setDrafts] = useState<Drafts>(() => draftsOf(item));
  const [state, setState] = useState<SaveState>("idle");
  const freeText = TIERS.some((tier) => item.tiers[tier].freeText);
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    setState("saving");
    void onSave(modelsOf(drafts)).then((saved) => {
      setState(saved ? "saved" : "failed");
    });
  };
  return (
    <form className="models-tiers" onSubmit={submit} aria-label={t("models.tiers.title")}>
      <p className="models-tiers__title">{t("models.tiers.title")}</p>
      <p className="privacy-meta">
        {freeText ? t("models.tiers.freeTextLead") : t("models.tiers.lead")}
      </p>
      <div className="models-tiers__grid">
        {TIERS.map((tier) => (
          <TierField
            key={tier}
            item={item}
            tier={tier}
            value={drafts[tier]}
            onChange={(value) => {
              setDrafts((latest) => ({ ...latest, [tier]: value }));
              setState("idle");
            }}
          />
        ))}
      </div>
      {needsModel(item, drafts) ? (
        <p className="privacy-meta">{t("models.tiers.needsModel")}</p>
      ) : null}
      <div className="privacy-actions">
        <Button type="submit" disabled={state === "saving"}>
          {state === "saving" ? t("models.tiers.saving") : t("models.tiers.save")}
        </Button>
      </div>
      <SaveNote state={state} />
    </form>
  );
}
