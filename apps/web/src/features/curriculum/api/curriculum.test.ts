import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { getCurriculum, requestCompile } from "./curriculum";
import { CurriculumApiError } from "./http";

const CURRICULUM = {
  version: 3,
  inputHash: "hash",
  createdAt: NOW,
  compiled: { concepts: [], prerequisites: [], path: [], representations: [], repairs: [] },
};
const JOB = {
  id: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d",
  kind: "curriculum.compile",
  status: "queued",
  attempt: 0,
  progress: null,
  resultRef: null,
};
const MATERIAL_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c4e";

describe("getCurriculum", () => {
  it("gets the newest version with credentials included and no version query", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, CURRICULUM));
    const version = await getCurriculum(THREAD_ID, {}, fetchImpl);
    expect(version).toEqual(CURRICULUM);
    expect(sent).toEqual([
      {
        url: `/api/v1/threads/${THREAD_ID}/curriculum`,
        method: "GET",
        body: undefined,
        credentials: "include",
      },
    ]);
  });

  it("adds the version query only when a version is given", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, CURRICULUM));
    await getCurriculum(THREAD_ID, { version: 3 }, fetchImpl);
    expect(sent[0]?.url).toBe(`/api/v1/threads/${THREAD_ID}/curriculum?version=3`);
  });

  it("encodes the thread id in the path", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, CURRICULUM));
    await getCurriculum("a/b", {}, fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/threads/a%2Fb/curriculum");
  });

  it("rejects a body that does not match the contract", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { threadId: THREAD_ID, version: 3 }));
    await expect(getCurriculum(THREAD_ID, {}, fetchImpl)).rejects.toThrow();
  });

  it("maps a 404 to a CurriculumApiError with status 404", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    const failure = getCurriculum(THREAD_ID, {}, fetchImpl);
    await expect(failure).rejects.toBeInstanceOf(CurriculumApiError);
    await expect(failure).rejects.toMatchObject({ status: 404 });
  });
});

describe("requestCompile", () => {
  it("posts with no body, credentials included, and returns the accepted job", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(202, JOB));
    const job = await requestCompile(THREAD_ID, {}, fetchImpl);
    expect(job).toEqual(JOB);
    expect(sent).toEqual([
      {
        url: `/api/v1/threads/${THREAD_ID}/curriculum/compile`,
        method: "POST",
        body: undefined,
        credentials: "include",
      },
    ]);
  });

  it("sends a goal and materials as the JSON body when given", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(202, JOB));
    await requestCompile(
      THREAD_ID,
      { goal: "Integrals for the exam", materialIds: [MATERIAL_ID] },
      fetchImpl,
    );
    expect(sent[0]?.body).toEqual({ goal: "Integrals for the exam", materialIds: [MATERIAL_ID] });
  });

  it("refuses a scope the contract does not allow, before sending", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(202, JOB));
    await expect(requestCompile(THREAD_ID, { goal: "" }, fetchImpl)).rejects.toThrow();
    expect(sent).toEqual([]);
  });

  it("encodes the thread id in the path", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(202, JOB));
    await requestCompile("a/b", {}, fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/threads/a%2Fb/curriculum/compile");
  });

  it("maps a 404 to a CurriculumApiError with status 404", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    await expect(requestCompile(THREAD_ID, {}, fetchImpl)).rejects.toMatchObject({
      name: "CurriculumApiError",
      status: 404,
    });
  });
});
