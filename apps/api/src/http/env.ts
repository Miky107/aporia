/** Variables set by middleware and read by routes. */
export type AppEnv = {
  Variables: {
    /** Learner id: the `sub` claim of the verified bearer token. */
    userId: string;
    /** Tenant claim of the token, when present. Row-level security is applied by the persistence adapter per owner. */
    tenant: string | undefined;
    requestId: string;
  };
};
