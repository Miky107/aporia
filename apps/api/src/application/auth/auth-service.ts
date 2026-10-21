// Composes the account, principal and OAuth operations into the AuthApi the HTTP layer consumes.
import { accountOps } from "./account-service.js";
import type { AuthApi, AuthServiceDeps } from "./auth-api.js";
import { oauthOps } from "./oauth-service.js";
import { principalOps } from "./principal-service.js";

export function createAuthService(deps: AuthServiceDeps): AuthApi {
  return { ...accountOps(deps), ...principalOps(deps), ...oauthOps(deps) };
}
