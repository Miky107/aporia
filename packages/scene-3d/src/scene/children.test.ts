import { expect, it } from "vitest";
import { resolveSpec } from "./resolve.js";
it("rejects malformed or unknown child fields instead of dropping geometry", () => {
  const spec = (child: Record<string, unknown>) => ({
    objects: [{ id: "group", shape: "group" as const, children: [child] }],
  });
  expect(() => resolveSpec(spec({ id: "bad", shape: "unknown" }), {})).toThrow();
  expect(() =>
    resolveSpec(
      spec({
        id: "line",
        shape: "line",
        points: [
          [0, 0, 0],
          [1, 0, 0],
        ],
      }),
      {},
    ),
  ).toThrow("points");
  expect(
    resolveSpec(
      spec({
        id: "line",
        shape: "line",
        path: [
          [0, 0, 0],
          [1, 0, 0],
        ],
      }),
      {},
    )[0]?.children,
  ).toHaveLength(1);
});
