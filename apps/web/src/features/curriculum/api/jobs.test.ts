import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { THREAD_ID } from "../../../test/fixtures";
import { link } from "../testData";
import { CurriculumApiError } from "./http";
import { cancelJob, getJob, isJobFinal } from "./jobs";
import { decideLink, listLinks } from "./links";

const JOB_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";
const LINK_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2e";
const JOB = {
  id: JOB_ID,
  kind: "curriculum.compile",
  status: "running",
  attempt: 1,
  progress: 0.4,
  resultRef: null,
};

describe("jobs client", () => {
  it("reads a job by id", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, JOB));
    await expect(getJob(JOB_ID, fetchImpl)).resolves.toEqual(JOB);
    expect(sent[0]).toMatchObject({
      url: `/api/v1/jobs/${JOB_ID}`,
      method: "GET",
      credentials: "include",
    });
  });

  it("cancels with DELETE and returns the job", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(202, { ...JOB, status: "cancelled" }));
    await expect(cancelJob(JOB_ID, fetchImpl)).resolves.toMatchObject({ status: "cancelled" });
    expect(sent[0]?.method).toBe("DELETE");
  });

  it("resolves null when the job already finished (409)", async () => {
    const { fetchImpl } = fetchSpy(
      jsonResponse(409, {
        type: "https://aporia.dev/problems/job-finished",
        title: "x",
        status: 409,
      }),
    );
    await expect(cancelJob(JOB_ID, fetchImpl)).resolves.toBeNull();
  });

  it("rethrows other failures", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, { title: "Not found", status: 404 }));
    await expect(cancelJob(JOB_ID, fetchImpl)).rejects.toBeInstanceOf(CurriculumApiError);
  });

  it("knows the final statuses", () => {
    expect(isJobFinal({ ...JOB, status: "running" })).toBe(false);
    expect(isJobFinal({ ...JOB, status: "queued" })).toBe(false);
    expect(isJobFinal({ ...JOB, status: "succeeded" })).toBe(true);
    expect(isJobFinal({ ...JOB, status: "cancelled" })).toBe(true);
  });
});

describe("links client", () => {
  it("lists links by status", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [], nextCursor: null }));
    await listLinks("suggested", fetchImpl);
    expect(sent[0]?.url).toBe("/api/v1/links?status=suggested");
  });

  it("lists the links of one thread with every filter as a query parameter", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [], nextCursor: null }));
    await listLinks(
      { status: "suggested", threadId: THREAD_ID, limit: 20, cursor: "abc" },
      fetchImpl,
    );
    expect(sent[0]?.url).toBe(
      `/api/v1/links?status=suggested&threadId=${THREAD_ID}&limit=20&cursor=abc`,
    );
  });

  it("returns each link with the titles of its two ends", async () => {
    const item = link(LINK_ID, { fromTitle: "Ohm's law", toTitle: null });
    const { fetchImpl } = fetchSpy(jsonResponse(200, { items: [item], nextCursor: null }));
    const page = await listLinks({}, fetchImpl);
    expect(page.items[0]).toMatchObject({ fromTitle: "Ohm's law", toTitle: null });
  });

  it("posts a decision to the link's confirm or reject path and returns the decided link", async () => {
    const decided = link(LINK_ID, { status: "rejected", decidedAt: "2026-10-19T10:00:00Z" });
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, decided));
    await expect(decideLink("a/b", "reject", fetchImpl)).resolves.toEqual(decided);
    expect(sent[0]).toMatchObject({ url: "/api/v1/links/a%2Fb/reject", method: "POST" });
  });

  it("rejects a decided link that does not match the link schema", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, {}));
    await expect(decideLink(LINK_ID, "confirm", fetchImpl)).rejects.toThrow();
  });
});
