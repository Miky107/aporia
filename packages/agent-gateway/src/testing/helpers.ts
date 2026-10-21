import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentGateway, type GatewayOptions } from "../gateway";
import type { AgentEvent, AgentGateway, AgentId } from "../ports";
import type { AgentCommand, AgentDefinition, HeadlessFormat } from "../registry";

export const ACP_FIXTURE = fileURLToPath(new URL("./fake-acp-agent.ts", import.meta.url));
export const HEADLESS_FIXTURE = fileURLToPath(new URL("./fake-headless-agent.ts", import.meta.url));

const trackedDirs: string[] = [];
const liveGateways: AgentGateway[] = [];

/** Creates a temporary directory that `cleanup` removes after the test. */
export async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "aporia-gw-"));
  trackedDirs.push(dir);
  return dir;
}

/** Registers a gateway so `cleanup` shuts it down even when a test fails midway. */
export function track<T extends AgentGateway>(gateway: T): T {
  liveGateways.push(gateway);
  return gateway;
}

/** Use as `afterEach(cleanup)`: shuts down gateways, then removes temporary folders. */
export async function cleanup(): Promise<void> {
  await Promise.all(liveGateways.splice(0).map((gateway) => gateway.shutdown()));
  await Promise.all(trackedDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
}

export async function collect(events: AsyncIterable<AgentEvent>): Promise<AgentEvent[]> {
  const out: AgentEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

/** Concatenates message text so assertions can read the agent's visible output. */
export function messageText(events: readonly AgentEvent[]): string {
  return events.flatMap((event) => (event.type === "message_chunk" ? [event.text] : [])).join("");
}

export function lastEvent(events: readonly AgentEvent[]): AgentEvent | undefined {
  return events[events.length - 1];
}

export function registryWith(definition: AgentDefinition): Record<AgentId, AgentDefinition> {
  return { "claude-code": definition, codex: definition, gemini: definition, copilot: definition };
}

/** Gateway whose every agent launches the ACP fake with the given scenario and arguments. */
export function acpGateway(
  scenario: string,
  extra: readonly string[] = [],
  options: GatewayOptions = {},
): AgentGateway {
  const command: AgentCommand = {
    transport: "acp",
    command: process.execPath,
    args: [ACP_FIXTURE, scenario, ...extra],
  };
  return track(
    createAgentGateway({
      which: () => Promise.resolve(process.execPath),
      probe: () => Promise.resolve(null),
      ...options,
      registry: registryWith({
        label: "Fixture agent",
        installHint: "Install the fixture",
        candidates: [command],
      }),
    }),
  );
}

/** Gateway whose every agent launches the headless fake with the given scenario. */
export function headlessGateway(
  format: HeadlessFormat,
  scenario: string,
  options: GatewayOptions = {},
): AgentGateway {
  const command: AgentCommand = {
    transport: "headless",
    command: process.execPath,
    args: [HEADLESS_FIXTURE, scenario],
    headlessFormat: format,
  };
  return track(
    createAgentGateway({
      which: () => Promise.resolve(process.execPath),
      probe: () => Promise.resolve(null),
      ...options,
      registry: registryWith({
        label: "Fixture agent",
        installHint: "Install the fixture",
        candidates: [command],
      }),
    }),
  );
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
