import { describe, expect, it } from "vitest";
import { createRecordingEmailSender } from "./recording-sender.js";

describe("recording email sender", () => {
  it("keeps messages in order and finds the latest by case-insensitive address", async () => {
    const sender = createRecordingEmailSender();
    await sender.send({ to: "Ana@Example.com", subject: "first", text: "1" });
    await sender.send({ to: "bea@example.com", subject: "other", text: "2" });
    await sender.send({ to: "ana@example.com", subject: "second", text: "3" });
    expect(sender.sent.map((message) => message.subject)).toEqual(["first", "other", "second"]);
    expect(sender.lastTo("ANA@example.com")?.subject).toBe("second");
    expect(sender.lastTo("nobody@example.com")).toBeUndefined();
  });
});
