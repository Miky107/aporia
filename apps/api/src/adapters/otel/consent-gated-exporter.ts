import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-base";
import { isGranted, type ConsentPolicy } from "../../ports/consent.js";

/** Names the learner a span belongs to. It is removed before export, so no raw account id leaves the process. */
export const OWNER_ATTRIBUTE = "aporia.owner_id";

/** Attribute keys that can carry learner or model text. They are removed unless the owner grants trace_content. */
const CONTENT_KEY =
  /^(gen_ai\.(prompt|completion|input|output)|input\.value|output\.value|langfuse\.(observation|trace)\.(input|output)|aporia\.content)/u;

type Attributes = ReadableSpan["attributes"];

/**
 * Decorates an exporter so ADR-025 is enforced before anything leaves the process.
 * Content attributes pass only for spans whose owner currently grants trace_content. A span with no owner, or whose
 * consent cannot be read, is exported without content, so a failing consent store fails closed.
 */
export function createConsentGatedExporter(
  inner: SpanExporter,
  consents: ConsentPolicy,
): SpanExporter {
  return {
    export: (spans, resultCallback) => {
      void gateSpans(spans, consents).then((gated) => {
        inner.export(gated, resultCallback);
      });
    },
    shutdown: () => inner.shutdown(),
  };
}

async function gateSpans(spans: ReadableSpan[], consents: ConsentPolicy): Promise<ReadableSpan[]> {
  const allowed = await contentAllowance(spans, consents);
  return spans.map((span) => {
    const owner = ownerOf(span);
    const keepContent = owner !== undefined && allowed.get(owner) === true;
    return withAttributes(span, filterAttributes(span.attributes, keepContent));
  });
}

/** One consent lookup per distinct owner in the batch. */
async function contentAllowance(
  spans: ReadableSpan[],
  consents: ConsentPolicy,
): Promise<Map<string, boolean>> {
  const owners = new Set(spans.flatMap((span) => ownerOf(span) ?? []));
  const entries = await Promise.all(
    [...owners].map(async (owner) => [owner, await allowsContent(owner, consents)] as const),
  );
  return new Map(entries);
}

async function allowsContent(owner: string, consents: ConsentPolicy): Promise<boolean> {
  try {
    return isGranted(await consents.latest(owner), "trace_content");
  } catch {
    return false;
  }
}

function ownerOf(span: ReadableSpan): string | undefined {
  const owner = span.attributes[OWNER_ATTRIBUTE];
  return typeof owner === "string" ? owner : undefined;
}

function filterAttributes(attributes: Attributes, keepContent: boolean): Attributes {
  return Object.fromEntries(
    Object.entries(attributes).filter(
      ([key]) => key !== OWNER_ATTRIBUTE && (keepContent || !CONTENT_KEY.test(key)),
    ),
  );
}

/** The span with other attributes. Methods and getters still come from the span, so exporters see a normal ReadableSpan. */
function withAttributes(span: ReadableSpan, attributes: Attributes): ReadableSpan {
  return new Proxy(span, {
    get: (target, property, receiver): unknown => {
      if (property === "attributes") return attributes;
      const value: unknown = Reflect.get(target, property, receiver);
      return value;
    },
  });
}
