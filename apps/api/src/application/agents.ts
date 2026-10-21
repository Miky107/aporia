import type { AgentStatus } from "@aporia/core/generated";

/** The coding agents installed on this desktop host. Detection only: nothing is started and no credentials are read. */
export interface AgentDirectory {
  list(): Promise<readonly AgentStatus[]>;
}
