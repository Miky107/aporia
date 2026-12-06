// Plumbing the tools share: what they receive, how a result or a refusal looks on the wire, and the one place a
// project is read. A refusal is a ToolFailure (or a domain error) and reaches the model as isError with the repair text.
import { z } from "zod";
import type { RuntimeIdentity } from "../guide/runtime.js";
import type { Playbooks } from "../guide/playbooks.js";
import { GraphError } from "../domain/nodes.js";
import { LocalizationError } from "../domain/localization.js";
import { RecordError } from "../domain/record.js";
import type { ProjectFile } from "../domain/types.js";
import type { Clock } from "../ports/clock.js";
import type { RequestLog } from "../ports/request-log.js";
import { type ProjectStore, StoreError } from "../ports/store.js";
import type { LibraryScene } from "../scenes/library.js";
import type { TextOptions } from "../scenes/truth.js";
import type { Localization } from "../shared/types.js";

export interface ToolDeps {
  readonly assetRoots?: (() => Promise<readonly string[]>) | undefined;
  readonly runtime?: RuntimeIdentity;
  readonly store: ProjectStore;
  readonly clock: Clock;
  /** APORIA_HOME. Reserved for tools that report where projects live; the store already reads it. */
  readonly home: string;
  readonly playbooks: Playbooks;
  readonly library: ReadonlyMap<string, LibraryScene>;
  /** Where the widget loads engine chunks from, when served over HTTP. */
  readonly assetsBase?: string | undefined;
  /** The request log (`${APORIA_HOME}/logs/server.log`); none in most tests. */
  readonly log?: RequestLog | undefined;
  /** The connected client as `name/version`, once it has initialized. */
  readonly client?: (() => string) | undefined;
  /** Whether the connected client declared MCP Apps support; a client that did not is told nothing about a card. */
  readonly clientShowsApps?: (() => boolean) | undefined;
}

/** A type alias, not an interface: the SDK's CallToolResult takes an index signature, which only aliases satisfy. */
export type ToolResult = {
  content: (
    | { type: "text"; text: string }
    | { type: "image"; data: string; mimeType: "image/png"; text?: never }
  )[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
  _meta?: Record<string, unknown>;
};

/** A refusal the model can act on: the message says what to change. */
export class ToolFailure extends Error {}

const REFUSALS: readonly (new (message: string) => Error)[] = [
  ToolFailure,
  RecordError,
  GraphError,
  LocalizationError,
  StoreError,
];

/** A successful result: the text the model reads, plus structured content and widget-only metadata. */
export const textResult = (
  body: string,
  extra: Pick<ToolResult, "structuredContent" | "_meta"> = {},
): ToolResult => ({
  content: [{ type: "text", text: body }],
  ...extra,
});

/** A refusal the model can read and act on. */
export const refusal = (message: string): ToolResult => ({
  content: [{ type: "text", text: message }],
  isError: true,
});

/** Runs a tool body. Refusals become isError results; anything else is a bug and propagates to the SDK. */
export async function guarded(body: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await body();
  } catch (error) {
    if (error instanceof Error && REFUSALS.some((kind) => error instanceof kind))
      return refusal(error.message);
    throw error;
  }
}

/** One tool: its registration metadata, its own input schema and its handler. */
export interface ToolSpec<Shape extends z.ZodRawShape> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly shape: Shape;
  /** The widget resource this tool's result opens (ui://aporia/...). */
  readonly ui?: string;
  /** Visible to the widget only; the model never sees or calls it. */
  readonly appOnly?: boolean;
  readonly handler: (input: z.infer<z.ZodObject<Shape>>) => Promise<ToolResult>;
}

/** Parses raw arguments with the tool's own schema and runs the handler, as the SDK does on every call. */
export function invoke<Shape extends z.ZodRawShape>(
  spec: ToolSpec<Shape>,
  raw: unknown,
): Promise<ToolResult> {
  return spec.handler(z.object(spec.shape).parse(raw));
}

export const noProject = (slug: string): ToolFailure =>
  new ToolFailure(
    `no project "${slug}"; call aporia_recall to list the projects, or aporia_begin to start one`,
  );

/** The project, or the refusal that names the slug to use. */
export function requireProject(project: ProjectFile | undefined, slug: string): ProjectFile {
  if (project === undefined) throw noProject(slug);
  return project;
}

/** UI translations and the reader's locale travel as data, never as engine language branches. */
export const localizationOf = (project: ProjectFile): Localization => ({
  locale: project.localization.locale,
  ...(project.localization.messages ? { messages: { ...project.localization.messages } } : {}),
});

/** The options the renderer needs to speak the project's language. */
export const textOptionsOf = (project: ProjectFile): TextOptions => localizationOf(project);

/** Registration wrapper: every handler runs under the refusal boundary, whoever calls it. */
export const defineTool = <Shape extends z.ZodRawShape>(
  spec: ToolSpec<Shape>,
): ToolSpec<Shape> => ({
  ...spec,
  handler: (input) => guarded(() => spec.handler(input)),
});
