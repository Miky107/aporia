// Routes the IDOR test (http/__tests__/idor.test.ts) exempts from the owner check, each with the reason it addresses no owner resource.
// Kept apart from idor-fixtures.ts so each file stays under the line budget.

/**
 * Parameterized routes that answer without a principal, by operationId, each with the reason it addresses no owner resource.
 * Any other parameterized route that answers anonymously fails the IDOR test.
 */
export const PUBLIC_ROUTE_ALLOWLIST: Partial<Record<string, string>> = {
  getAuthOauthByProviderStart:
    "Public sign-in entry point. The provider is a fixed enum and no account resource is addressed.",
  getAuthOauthByProviderCallback:
    "Public OAuth callback. Identity comes from the provider exchange and the state cookie, not from a stored owner id.",
};

/**
 * Principal routes with a path parameter that address no owned resource, by operationId, each with the reason. A
 * provider sign-in is bound to the caller's session and provider rather than to a stored row, so a foreign learner is
 * not answered with 404. settings-providers.test.ts covers the foreign-state, no-stored-key and owner cases instead.
 */
export const OWNERLESS_ROUTE_ALLOWLIST: Partial<Record<string, string>> = {
  postSettingsProvidersByProviderOauthStart:
    "Starts a sign-in for the caller's session. The provider is a registry id; no stored resource is addressed.",
  postSettingsProvidersByProviderOauthCallback:
    "Completes the caller's own sign-in. The state is single-use and bound to the session and provider, so another learner gets 422 and nothing is stored.",
};
