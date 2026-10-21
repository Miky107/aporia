import { useCallback, useEffect, useState } from "react";

import {
  ApiError,
  completeProviderOAuth,
  deleteConnection,
  listConnections,
  setModels,
  startProviderOAuth,
  storeCredential,
  testConnection,
} from "./api";
import type {
  NewCredential,
  ProviderConnection,
  ProviderId,
  ProviderModels,
  ProviderTestResult,
} from "./api";
import { readOAuthReturn, rememberOAuthStart, withoutOAuthParams } from "./oauthReturn";

export type ModelsView =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly signedOut: boolean }
  | { readonly kind: "ready"; readonly items: readonly ProviderConnection[] };

/** One OAuth sign-in at a time: starting it leaves the page, and the return finishes it. */
export type OAuthState =
  | { readonly kind: "idle" | "connecting" }
  | { readonly kind: "finishing" | "connected"; readonly provider?: ProviderId }
  | { readonly kind: "failed"; readonly reason: "expired" | "failed" };

export type AddOutcome = "saved" | "refused" | "failed";

export type TestOutcome =
  | { readonly kind: "done"; readonly result: ProviderTestResult }
  | { readonly kind: "limited"; readonly seconds: number }
  | { readonly kind: "failed" };

export interface ModelsControls {
  readonly view: ModelsView;
  readonly oauth: OAuthState;
  /** Loads the list again from a load error. */
  readonly retry: () => void;
  readonly add: (input: NewCredential) => Promise<AddOutcome>;
  readonly remove: (provider: ProviderId) => Promise<boolean>;
  readonly test: (provider: ProviderId) => Promise<TestOutcome>;
  readonly saveModels: (provider: ProviderId, models: ProviderModels) => Promise<boolean>;
  /** Starts the OAuth sign-in of a provider whose registry entry offers oauth_pkce. */
  readonly connectOAuth: (provider: ProviderId) => void;
}

type Update = (items: readonly ProviderConnection[]) => readonly ProviderConnection[];

const statusOf = (error: unknown): number | null =>
  error instanceof ApiError ? error.status : null;

/** The connection list and the edits that keep it current without a refetch. */
function useConnectionList() {
  const [view, setView] = useState<ModelsView>({ kind: "loading" });
  const reload = useCallback(() => {
    listConnections().then(
      (items) => {
        setView({ kind: "ready", items });
      },
      (error: unknown) => {
        setView({ kind: "error", signedOut: statusOf(error) === 401 });
      },
    );
  }, []);
  const retry = useCallback(() => {
    setView({ kind: "loading" });
    reload();
  }, [reload]);
  const update = useCallback((change: Update) => {
    setView((latest) =>
      latest.kind === "ready" ? { kind: "ready", items: change(latest.items) } : latest,
    );
  }, []);
  return { view, reload, retry, update };
}

function useConnectionActions(reload: () => void, update: (change: Update) => void) {
  const add = useCallback(
    (input: NewCredential): Promise<AddOutcome> =>
      storeCredential(input).then(
        (): AddOutcome => {
          reload();
          return "saved";
        },
        (error: unknown): AddOutcome =>
          statusOf(error) === 422 && input.baseUrl !== undefined ? "refused" : "failed",
      ),
    [reload],
  );
  const remove = useCallback(
    (provider: ProviderId): Promise<boolean> =>
      deleteConnection(provider).then(
        () => {
          update((items) => items.filter((item) => item.provider !== provider));
          return true;
        },
        () => false,
      ),
    [update],
  );
  const saveModels = useCallback(
    (provider: ProviderId, models: ProviderModels): Promise<boolean> =>
      setModels(provider, models).then(
        (saved) => {
          update((items) => items.map((item) => (item.provider === provider ? saved : item)));
          return true;
        },
        () => false,
      ),
    [update],
  );
  return { add, remove, saveModels };
}

function useConnectionTest(update: (change: Update) => void) {
  return useCallback(
    (provider: ProviderId): Promise<TestOutcome> =>
      testConnection(provider).then(
        (result): TestOutcome => {
          const patch = { status: result.status, validatedAt: result.validatedAt };
          update((items) =>
            items.map((item) => (item.provider === provider ? { ...item, ...patch } : item)),
          );
          return { kind: "done", result };
        },
        (error: unknown): TestOutcome =>
          error instanceof ApiError && error.status === 429
            ? { kind: "limited", seconds: error.retryAfterSeconds ?? 60 }
            : { kind: "failed" },
      ),
    [update],
  );
}

/**
 * OAuth sign-in (any provider whose registry entry offers oauth_pkce): the server starts PKCE, this tab keeps the provider and state and
 * leaves for the provider. On the way back the code and the kept state finish the connection, and the address loses
 * the parameters before anything else.
 */
function useProviderOAuth(reload: () => void, navigate: (url: string) => void) {
  const [state, setState] = useState<OAuthState>({ kind: "idle" });
  const connect = useCallback(
    (provider: ProviderId) => {
      setState({ kind: "connecting" });
      startProviderOAuth(provider).then(
        (authorization) => {
          rememberOAuthStart(provider, authorization.state, window.sessionStorage);
          navigate(authorization.authorizeUrl);
        },
        () => {
          setState({ kind: "failed", reason: "failed" });
        },
      );
    },
    [navigate],
  );
  useEffect(() => {
    const back = readOAuthReturn(window.location.href, window.sessionStorage);
    if (back.kind === "none") return;
    window.history.replaceState(window.history.state, "", withoutOAuthParams(window.location.href));
    if (back.kind === "stale") {
      setState({ kind: "failed", reason: "expired" });
      return;
    }
    setState({ kind: "finishing", provider: back.provider });
    completeProviderOAuth(back.provider, { code: back.code, state: back.state }).then(
      () => {
        setState({ kind: "connected", provider: back.provider });
        reload();
      },
      (error: unknown) => {
        setState({ kind: "failed", reason: statusOf(error) === 422 ? "expired" : "failed" });
      },
    );
  }, [reload]);
  return { state, connect };
}

/** The learner's provider connections (BYOK) and every change to them. Each change waits for the server. */
export function useModels(navigate: (url: string) => void): ModelsControls {
  const { view, reload, retry, update } = useConnectionList();
  const actions = useConnectionActions(reload, update);
  const test = useConnectionTest(update);
  const oauth = useProviderOAuth(reload, navigate);
  useEffect(() => {
    reload();
  }, [reload]);
  return {
    view,
    retry,
    test,
    ...actions,
    oauth: oauth.state,
    connectOAuth: oauth.connect,
  };
}
