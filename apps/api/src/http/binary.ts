/** A body that is streamed as bytes rather than serialised as JSON. Used by the export download. */
export interface BinaryStream {
  readonly contentType: string;
  readonly length?: number;
  /** Plain ASCII file name for Content-Disposition. Callers pass only ids they generated. */
  readonly filename?: string;
  readonly chunks: AsyncIterable<Uint8Array>;
}

/**
 * Streams the chunks as the response body. Headers set here always win over any the route passed.
 * Binary bodies are personal data (export bundles carry a query-string token), so they are never cached or sent as a
 * Referer (ADR-041, decision e).
 */
export function binaryResponse(stream: BinaryStream, status: number, headers: Headers): Response {
  headers.set("content-type", stream.contentType);
  headers.set("cache-control", "no-store");
  headers.set("referrer-policy", "no-referrer");
  if (stream.length !== undefined) headers.set("content-length", String(stream.length));
  if (stream.filename !== undefined)
    headers.set("content-disposition", `attachment; filename="${stream.filename}"`);
  return new Response(toWebStream(stream.chunks), { status, headers });
}

function toWebStream(chunks: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> {
  const iterator = chunks[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done === true) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel(reason: unknown) {
      await iterator.return?.(reason);
    },
  });
}
