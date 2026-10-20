export type AttributeValue = string | number | boolean;
export type Attributes = Readonly<Record<string, AttributeValue>>;

export interface RuntimeSpan {
  setAttributes(attributes: Attributes): void;
  startChild(name: string, attributes?: Attributes): RuntimeSpan;
  end(status: "ok" | "error"): void;
}

export interface RuntimeTracer {
  startSpan(name: string, attributes?: Attributes, traceparent?: string): RuntimeSpan;
}
