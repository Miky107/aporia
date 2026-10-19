import type { Params } from "../model/index.js";
import { isRecord } from "../props/read.js";

const WHOLE_PARAM = /^\$([A-Za-z_]\w*)$/;

/** Deeply replaces strings that are exactly `$name` by the param value; other strings stay (expressions read `$params` themselves). */
export function substituteParams(value: unknown, params: Params): unknown {
  if (typeof value === "string") {
    const name = WHOLE_PARAM.exec(value)?.[1];
    return name !== undefined && Object.hasOwn(params, name) ? params[name] : value;
  }
  if (Array.isArray(value)) return (value as unknown[]).map((item) => substituteParams(item, params));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substituteParams(v, params)]));
  return value;
}
