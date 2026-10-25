import { expect, it } from "vitest";
import { waitForResource } from "./abort.js";
it("rejects aborted waits and consumes late failures without changing the settled result", async () => {
  const controller = new AbortController();
  let reject: (reason: Error) => void = () => {};
  const pending = waitForResource(
    new Promise<void>((_, fail) => {
      reject = fail;
    }),
    controller.signal,
  );
  const rejected = expect(pending).rejects.toThrow();
  controller.abort();
  await rejected;
  reject(new Error("Late failure"));
  await expect(
    waitForResource(Promise.reject(new Error("Already failed")), controller.signal),
  ).rejects.toThrow();
  await expect(waitForResource(Promise.resolve(2))).resolves.toBe(2);
  await expect(waitForResource(Promise.resolve(3), new AbortController().signal)).resolves.toBe(3);
  const named = new AbortController();
  named.abort("Failure");
  await expect(waitForResource(Promise.resolve(), named.signal)).rejects.toThrow("Failure");
});
