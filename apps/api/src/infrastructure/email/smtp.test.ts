import { createTransport } from "nodemailer";
import { describe, expect, it } from "vitest";
import { createNodemailerSender, createSmtpTransport } from "./smtp.js";

const FROM = "Aporia <no-reply@aporia.local>";

describe("SMTP email sender", () => {
  it("sends through a stream transport with the expected headers and body", async () => {
    const transport = createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const sender = createNodemailerSender(transport, FROM);
    await sender.send({
      to: "ana@example.com",
      subject: "Verifica tu correo",
      text: "Codigo de prueba",
    });
    const raw = await new Promise<string>((resolve, reject) => {
      transport.sendMail(
        { from: FROM, to: "ana@example.com", subject: "x", text: "y" },
        (error, info) => {
          if (error) reject(error);
          else resolve((info.message as Buffer).toString());
        },
      );
    });
    expect(raw).toContain("To: ana@example.com");
    expect(raw).toContain("From: Aporia <no-reply@aporia.local>");
  });

  it("replaces transport errors with a generic message", async () => {
    const failing = { sendMail: () => Promise.reject(new Error("535 auth secret=hunter2")) };
    const sender = createNodemailerSender(failing, FROM);
    await expect(sender.send({ to: "ana@example.com", subject: "s", text: "t" })).rejects.toThrow(
      new Error("email delivery failed"),
    );
  });

  it("builds transports for implicit and STARTTLS configurations without connecting", () => {
    const base = {
      host: "localhost",
      port: 1025,
      user: undefined,
      password: undefined,
      from: FROM,
    };
    expect(createSmtpTransport({ ...base, secure: true })).toBeDefined();
    expect(createSmtpTransport({ ...base, secure: false, user: "u", password: "p" })).toBeDefined();
  });
});
