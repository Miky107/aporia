import { useId, useState } from "react";
import type { ReactNode } from "react";

import type { ProviderGroup } from "@aporia/core/generated";

import { Button, TextField } from "../../design-system";
import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import type { NewCredential, ProviderId } from "./api";
import { ProviderForm } from "./ProviderForm";
import { currentRuntime, groupedProviders, providerLabel } from "./providers";
import type { ProviderGroupList } from "./providers";
import type { AddOutcome, OAuthState } from "./useModels";

const GROUP_LABEL: Readonly<Record<ProviderGroup, MessageKey>> = {
  api_key: "models.group.api_key",
  compatible: "models.group.compatible",
  subscription: "models.group.subscription",
  local: "models.group.local",
  agent: "models.group.agent",
  voice: "models.group.voice",
};

interface GroupProps {
  readonly entry: ProviderGroupList;
  readonly onPick: (provider: ProviderId) => void;
}

/** One registry group: a heading and its providers as buttons, in registry order. */
function Group({ entry, onPick }: GroupProps): ReactNode {
  const headingId = useId();
  return (
    <div className="models-picker__group" role="group" aria-labelledby={headingId}>
      <h4 className="models-picker__heading" id={headingId}>
        {t(GROUP_LABEL[entry.group])}
      </h4>
      <ul className="models-picker__list">
        {entry.providers.map((spec) => (
          <li key={spec.id}>
            <button
              type="button"
              className="models-picker__option"
              onClick={() => {
                onPick(spec.id);
              }}
            >
              {providerLabel(spec.id)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Search plus the grouped list. The search matches labels in both languages, ids and registry aliases. */
function Picker({ onPick }: { readonly onPick: (provider: ProviderId) => void }): ReactNode {
  const [query, setQuery] = useState("");
  const groups = groupedProviders(currentRuntime(), query);
  return (
    <>
      <TextField
        label={t("models.picker.search")}
        hideLabel={false}
        type="search"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      {groups.length === 0 ? (
        <p className="privacy-status" role="status">
          {t("models.picker.noMatch", { query: query.trim() })}
        </p>
      ) : (
        groups.map((entry) => <Group key={entry.group} entry={entry} onPick={onPick} />)
      )}
    </>
  );
}

export interface AddProviderProps {
  readonly oauth: OAuthState;
  readonly onConnectOAuth: (provider: ProviderId) => void;
  readonly onAdd: (input: NewCredential) => Promise<AddOutcome>;
}

/** "Add a provider": pick one from the registry's groups, then connect it by the methods it offers. */
export function AddProvider({ oauth, onConnectOAuth, onAdd }: AddProviderProps): ReactNode {
  const [chosen, setChosen] = useState<ProviderId | null>(null);
  return (
    <div className="models-add" aria-labelledby="models-add-title">
      <h3 className="models-add__title" id="models-add-title">
        {t("models.picker.title")}
      </h3>
      {chosen === null ? (
        <Picker onPick={setChosen} />
      ) : (
        <>
          <ProviderForm
            provider={chosen}
            oauth={oauth}
            onConnectOAuth={onConnectOAuth}
            onAdd={onAdd}
          />
          <div className="privacy-actions">
            <Button
              onClick={() => {
                setChosen(null);
              }}
            >
              {t("models.picker.change")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
