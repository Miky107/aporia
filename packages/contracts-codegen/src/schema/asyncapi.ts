import { ContractError, asRecord, asSchema, resolvePointer, type SchemaNode } from "./types.js";

export interface ChannelMessage {
  /** Wire name, e.g. `tutor.delta`. */
  readonly name: string;
  readonly payload: SchemaNode;
}

export interface ChannelDef {
  readonly address: string;
  readonly messages: readonly ChannelMessage[];
}

/** Reads one channel of an AsyncAPI 3 document, following `$ref`s to `components.messages`. */
export function readChannel(doc: unknown, channelName: string): ChannelDef {
  const channels = asRecord(asRecord(doc, "asyncapi")["channels"], "channels");
  const channel = asRecord(channels[channelName], `channel ${channelName}`);
  const messages = asRecord(channel["messages"], `${channelName}.messages`);
  return {
    address: String(channel["address"]),
    messages: Object.entries(messages)
      .map(([name, entry]) => {
        const ref = asRecord(entry, `${channelName}.${name}`)["$ref"];
        if (typeof ref !== "string") throw new ContractError(`${channelName}.${name}: expected a $ref to components.messages`);
        const message = asRecord(resolvePointer(doc, ref), ref);
        return { name, payload: asSchema(message["payload"], `${ref} payload`) };
      })
      .sort((a, b) => (a.name < b.name ? -1 : 1)),
  };
}
