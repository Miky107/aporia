import { exportConst, pascal } from "../emit/literal.js";
import { readChannel, type ChannelDef } from "../schema/asyncapi.js";
import { createResolver, loadDomainSchemas } from "../schema/domain.js";
import { schemaToZod } from "../schema/to-zod.js";
import { resolvePointer, asSchema } from "../schema/types.js";
import type { Generator } from "./types.js";

const SESSION_CHANNEL = "session-stream";
const VOICE_CHANNEL = "voice-audio";

interface Rendered {
  readonly code: string;
  readonly used: ReadonlySet<string>;
}

function renderPayloads(channel: ChannelDef, convert: (node: ReturnType<typeof asSchema>) => string): string {
  return channel.messages
    .map(({ name, payload }) => {
      const id = pascal(name);
      return `export const ${id}PayloadSchema = ${convert(payload)};\nexport type ${id}Payload = z.infer<typeof ${id}PayloadSchema>;\n`;
    })
    .join("\n");
}

function renderUnion(channel: ChannelDef, unionName: string, nameList: string): string {
  const members = channel.messages
    .map(({ name }) => `  z.object({ event: z.literal(${JSON.stringify(name)}), data: ${pascal(name)}PayloadSchema }),`)
    .join("\n");
  const names = JSON.stringify(channel.messages.map((m) => m.name));
  return `export const ${unionName}Schema = z.discriminatedUnion("event", [\n${members}\n]);
export type ${unionName} = z.infer<typeof ${unionName}Schema>;
export type ${unionName}Name = ${unionName}["event"];
export const ${nameList} = ${names} as const;
`;
}

function render(doc: unknown, domain: ReturnType<typeof loadDomainSchemas>): Rendered {
  const used = new Set<string>();
  const ctx = { resolveRef: createResolver(doc, domain, used) };
  const convert = (node: ReturnType<typeof asSchema>): string => schemaToZod(node, ctx);
  const session = readChannel(doc, SESSION_CHANNEL);
  const voice = readChannel(doc, VOICE_CHANNEL);
  const envelope = asSchema(resolvePointer(doc, "#/components/schemas/envelope"), "envelope");
  const code = [
    `/** Fields every session-stream event carries. */\nexport const EnvelopeSchema = ${convert(envelope)};\nexport type Envelope = z.infer<typeof EnvelopeSchema>;\n`,
    renderPayloads(session, convert),
    renderPayloads(voice, convert),
    `/** One SSE event: \`event\` is the SSE event name, \`data\` the JSON payload. */`,
    renderUnion(session, "SessionEvent", "SESSION_EVENT_NAMES"),
    `/** One WebSocket JSON message on the voice channel (audio frames client->server are binary and not modelled). */`,
    renderUnion(voice, "VoiceMessage", "VOICE_MESSAGE_NAMES"),
    exportConst("CHANNEL_ADDRESSES", 'Readonly<Record<"session-stream" | "voice-audio", string>>', {
      [SESSION_CHANNEL]: session.address,
      [VOICE_CHANNEL]: voice.address,
    }),
  ].join("\n");
  return { code, used };
}

export const asyncapiGenerator: Generator = {
  file: "asyncapi.ts",
  generate: (ctx) => {
    const { code, used } = render(ctx.load("asyncapi.yaml"), loadDomainSchemas(ctx));
    const imports = [...used].sort().join(", ");
    return [`import { z } from "zod";`, imports === "" ? "" : `import { ${imports} } from "./schemas.js";`, "", code].join("\n");
  },
};
