import type { Principal } from "../../ports/auth.js";
import { DEFAULT_TENANT_ID } from "./shared.js";

/**
 * The single account of the desktop profile (ADR-046: no sign-in). Fixed, so the same learner and data come back after
 * a restart. The row is created on first boot and is never a real mailbox.
 */
export const LOCAL_USER_ID = "00000000-0000-4000-8000-00000000d501";
export const LOCAL_USER_EMAIL = "local@aporia.invalid";

/** The principal every loopback request carries. The bearer token already proved the caller is the desktop shell. */
export const LOCAL_PRINCIPAL: Principal = {
  userId: LOCAL_USER_ID,
  tenantId: DEFAULT_TENANT_ID,
  credential: "personal-token",
  credentialId: "loopback",
  scopes: ["read", "write"],
};
