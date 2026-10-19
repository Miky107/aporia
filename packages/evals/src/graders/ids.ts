export const GRADER_IDS = ["schema", "field-match", "range", "contains", "json-path-equals"] as const;

export type GraderId = (typeof GRADER_IDS)[number];

export function isGraderId(value: string): value is GraderId {
  return (GRADER_IDS as readonly string[]).includes(value);
}
