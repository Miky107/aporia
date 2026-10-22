import { expect, test } from "vitest";
import { SCOPE, SPEC } from "../test-fixtures.js";
import { toTable } from "./table.js";

test("the columns are the translated headers, in order", () => {
  expect(toTable(SPEC, SCOPE, { locale: "en" }).columns).toEqual([
    "id",
    "shape",
    "label",
    "material",
    "x",
    "y",
    "z",
    "visible",
  ]);
});

test("one row per object, children included, with its resolved placement", () => {
  const table = toTable(SPEC, SCOPE, { locale: "en" });
  expect(table.rows).toHaveLength(19);
  expect(table.rows.find((r) => r[0] === "femur")).toEqual([
    "femur",
    "cylinder",
    "Femur",
    "bone",
    "0",
    "1.5",
    "0",
    "yes",
  ]);
  expect(table.rows.find((r) => r[0] === "cube")?.at(-1)).toBe("no");
});

test("numbers and words follow the locale and the host's messages", () => {
  const table = toTable(SPEC, SCOPE, { locale: "de", messages: { "table.id": "ID" } });
  expect(table.columns[0]).toBe("ID");
  expect(table.rows.find((r) => r[0] === "femur")?.[5]).toBe("1,5");
});
