export { checkFromErrors } from "./check-result";
export { toJson, toSummaryJson } from "./json";
export { toMarkdown } from "./markdown";
export { createJsonlSink, NULL_SINK, type ResultSink } from "./sink";
export { passesGate, summarize, type ReportSummary } from "./summary";
export { summaryDoc, type SummaryDoc } from "./summary-doc";
export type { CheckResult, Facets, GraderOutcome, Level, RunReport } from "./types";
