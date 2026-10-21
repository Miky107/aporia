import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import { authorizationFor } from "./http.js";

export interface SseFrame {
  readonly id?: number;
  readonly event?: string;
  readonly data?: Record<string, unknown>;
  readonly comment?: string;
}

/** Parses one SSE block (the text between blank lines) into a frame. */
export function parseSseBlock(block: string): SseFrame {
  const frame: { id?: number; event?: string; data?: Record<string, unknown>; comment?: string } =
    {};
  for (const line of block.split("\n")) {
    if (line.startsWith(": ")) frame.comment = line.slice(2);
    else if (line.startsWith("id: ")) frame.id = Number(line.slice(4));
    else if (line.startsWith("event: ")) frame.event = line.slice(7);
    else if (line.startsWith("data: "))
      frame.data = JSON.parse(line.slice(6)) as Record<string, unknown>;
  }
  return frame;
}

export interface StreamOptions {
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  /** Learner whose personal access token is sent. Defaults to the owner learner. */
  readonly as?: string;
  /** Sends this raw credential as the bearer token instead of a learner's token. */
  readonly token?: string;
  /** Send no Authorization header, for example to exercise cookie authentication. */
  readonly anonymous?: boolean;
}

export interface OpenStream {
  readonly status: number;
  readonly frames: SseFrame[];
  /** Resolves once `predicate` matches the frames read so far, or rejects after `timeoutMs`. */
  waitFor(
    predicate: (frames: readonly SseFrame[]) => boolean,
    timeoutMs?: number,
  ): Promise<SseFrame[]>;
  close(): void;
}

/** Splits buffered text at blank lines; the trailing partial block stays in `rest`. */
export function splitBlocks(buffer: string): { blocks: string[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  return { blocks: parts.filter((part) => part.trim() !== ""), rest };
}

/** Opens the SSE stream through `app.request` and reads frames from the response body as they arrive. */
export async function openStream(app: Hono<AppEnv>, options: StreamOptions): Promise<OpenStream> {
  const controller = new AbortController();
  const authorization = await authorizationFor(app, options);
  const headers: Record<string, string> = {
    ...(authorization === undefined ? {} : { authorization }),
    ...options.headers,
  };
  const response = await app.request(options.path, { headers, signal: controller.signal });
  const frames: SseFrame[] = [];
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let waiter: (() => void) | undefined;

  const pump = async (): Promise<void> => {
    if (reader === undefined) return;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const split = splitBlocks(buffer);
      buffer = split.rest;
      for (const block of split.blocks) frames.push(parseSseBlock(block));
      waiter?.();
    }
  };
  void pump().catch(() => undefined);

  return {
    status: response.status,
    frames,
    waitFor: (predicate, timeoutMs = 2000) =>
      new Promise<SseFrame[]>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(
            new Error(
              `timed out after ${String(timeoutMs)} ms with ${String(frames.length)} frames`,
            ),
          );
        }, timeoutMs);
        const check = (): void => {
          if (!predicate(frames)) return;
          clearTimeout(timer);
          waiter = undefined;
          resolve([...frames]);
        };
        waiter = check;
        check();
      }),
    close: () => {
      controller.abort();
    },
  };
}
