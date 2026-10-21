import { SpeechError } from "../../ports/speech.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Maps any failure while talking to an engine to the SpeechError reason the client may see. */
function failureOf(error: unknown, signal: AbortSignal, timeoutMs: number): SpeechError {
  if (signal.aborted)
    return new SpeechError(
      "timeout",
      `speech engine did not answer within ${String(timeoutMs)} ms`,
    );
  const detail = error instanceof Error ? error.message : String(error);
  return new SpeechError("unavailable", `speech engine unreachable: ${detail}`);
}

/**
 * Sends one request under a deadline. The deadline covers the body read as well, so a stalled engine
 * is reported as a timeout whether it stalls on headers or on the payload.
 */
export async function callEngine(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: FetchLike,
): Promise<{ readonly response: Response; readonly signal: AbortSignal }> {
  const signal = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(url, { ...init, signal });
  } catch (error) {
    throw failureOf(error, signal, timeoutMs);
  }
  if (response.status >= 500) {
    throw new SpeechError("unavailable", `speech engine answered ${String(response.status)}`);
  }
  if (!response.ok) {
    throw new SpeechError(
      "rejected",
      `speech engine refused the request with ${String(response.status)}`,
    );
  }
  return { response, signal };
}

/** Reads the body through `read`, mapping stream failures and deadline aborts the same way as `callEngine`. */
export async function readEngineBody<T>(
  read: () => Promise<T>,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    throw failureOf(error, signal, timeoutMs);
  }
}

/** "es-ES" and "es" both become "es". Engines take the primary subtag only. */
export function primaryLanguage(lang: string): string {
  return lang.toLowerCase().split("-")[0] ?? lang.toLowerCase();
}
