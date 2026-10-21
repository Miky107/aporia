import type { ProxyTrust } from "../infrastructure/net/proxy-trust.js";
import type { Principal } from "../ports/auth.js";

/** Variables set by middleware and read by routes. */
export type AppEnv = {
  Variables: {
    /** Set by the principal middleware when a valid session cookie or personal access token was presented. */
    principal: Principal | undefined;
    requestId: string;
    /** Set by the proxy-trust middleware: which socket peers may vouch for X-Forwarded-For (ADR-041 decision b). */
    proxyTrust?: ProxyTrust;
  };
};
