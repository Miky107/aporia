import type { SceneSpec } from "@aporia/core";
import { createModel, type Params } from "../model/index.js";
import type { Props } from "../props/read.js";

/** A scene made only of the sampled model as a `table`: the universal degradation target (ADR-028). */
export function tableProps(model: SceneSpec["model"], params: Params): Props {
  const data = createModel(model, params).table();
  return { type: "table", id: "table", columns: data.columns, rows: data.rows, sortBy: data.columns[0]?.key };
}
