import { lookup } from "node:dns/promises";

/** Resolves a host to the addresses a request would reach (anti DNS-rebinding input of TL-03). */
export type HostResolver = (host: string) => Promise<readonly string[]>;

export const resolveHost: HostResolver = async (host) => {
  try {
    const records = await lookup(host, { all: true });
    return records.map((record) => record.address);
  } catch {
    return [];
  }
};
