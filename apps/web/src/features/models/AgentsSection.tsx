import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { isDesktopRuntime } from "../session/api/apiRuntime";
import { listAgents } from "./agentsApi";
import type { AgentsResult, CodingAgent } from "./agentsApi";

type AgentsView = { readonly kind: "loading" } | { readonly kind: "failed" } | AgentsResult;

function useAgents(load: () => Promise<AgentsResult>): AgentsView {
  const [view, setView] = useState<AgentsView>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    load().then(
      (result) => {
        if (live) setView(result);
      },
      () => {
        if (live) setView({ kind: "failed" });
      },
    );
    return () => {
      live = false;
    };
  }, [load]);
  return view;
}

function AgentRow({ agent }: { readonly agent: CodingAgent }): ReactNode {
  const installed =
    agent.version === null
      ? t("models.agents.installed")
      : t("models.agents.installedVersion", { version: agent.version });
  return (
    <li className="models-agent">
      <p className="models-connection__title">{agent.name}</p>
      <p className="models-status" data-status={agent.available ? "ok" : "untested"}>
        {agent.available ? installed : t("models.agents.missing")}
      </p>
      {agent.notes === null ? null : <p className="privacy-meta">{agent.notes}</p>}
    </li>
  );
}

function AgentsBody({ view }: { readonly view: AgentsView }): ReactNode {
  if (view.kind === "loading") {
    return (
      <p className="privacy-status" role="status">
        {t("models.agents.loading")}
      </p>
    );
  }
  if (view.kind === "unavailable" || view.kind === "failed") {
    return (
      <p className="privacy-status">
        {view.kind === "failed" ? t("models.agents.failed") : t("models.agents.unavailable")}
      </p>
    );
  }
  if (view.agents.length === 0) {
    return <p className="privacy-status">{t("models.agents.empty")}</p>;
  }
  return (
    <>
      <ul className="models-list">
        {view.agents.map((agent) => (
          <AgentRow key={agent.id} agent={agent} />
        ))}
      </ul>
      {view.agents.some((agent) => agent.selectable) ? null : (
        <p className="privacy-meta">{t("models.agents.readOnly")}</p>
      )}
    </>
  );
}

const loadAgents = (): Promise<AgentsResult> => listAgents();

export interface AgentsSectionProps {
  /** Tests replace the request. */
  readonly load?: () => Promise<AgentsResult>;
}

/**
 * Desktop only: the coding agents installed on this computer (Claude Code, Codex), which use the learner's own
 * sign-in. Read-only until the API can select one as a session backend; hosted web never shows it.
 */
export function AgentsSection({ load = loadAgents }: AgentsSectionProps): ReactNode {
  return isDesktopRuntime() ? <DesktopAgents load={load} /> : null;
}

function DesktopAgents({ load }: { readonly load: () => Promise<AgentsResult> }): ReactNode {
  const view = useAgents(load);
  return (
    <div className="models-agents" aria-labelledby="models-agents-title">
      <h3 className="models-add__title" id="models-agents-title">
        {t("models.agents.title")}
      </h3>
      <p className="privacy-meta">{t("models.agents.lead")}</p>
      <AgentsBody view={view} />
    </div>
  );
}
