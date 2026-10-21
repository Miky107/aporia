import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { getCoverage } from "./coverage";
import { CurriculumApiError } from "./http";

const COVERAGE_ROW = {
  conceptKey: "area-under-curve",
  current: "practiced",
  lastAt: NOW,
  marks: { seen: NOW, practiced: NOW },
};

describe("getCoverage", () => {
  it("gets the coverage rows with credentials included and returns them", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, [COVERAGE_ROW]));
    const rows = await getCoverage(THREAD_ID, fetchImpl);
    expect(rows).toEqual([COVERAGE_ROW]);
    expect(sent).toEqual([
      {
        url: `/api/v1/threads/${THREAD_ID}/coverage`,
        method: "GET",
        body: undefined,
        credentials: "include",
      },
    ]);
  });

  it("encodes the thread id in the path", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, []));
    await getCoverage("a/b", fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/threads/a%2Fb/coverage");
  });

  it("maps a 404 to a CurriculumApiError with status 404", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    const failure = getCoverage(THREAD_ID, fetchImpl);
    await expect(failure).rejects.toBeInstanceOf(CurriculumApiError);
    await expect(failure).rejects.toMatchObject({ status: 404 });
  });
});
