import { createTransport, type Transporter } from "nodemailer";
import type { EmailSender } from "../../ports/email.js";

export interface SmtpConfig {
  readonly host: string;
  readonly port: number;
  /** Implicit TLS (port 465 style). When false, STARTTLS is used when the server offers it. */
  readonly secure: boolean;
  readonly user: string | undefined;
  readonly password: string | undefined;
  readonly from: string;
}

const TIMEOUT_MS = 10_000;

/** Builds a Nodemailer transport. Nothing connects until the first `sendMail`. */
export function createSmtpTransport(config: SmtpConfig): Transporter {
  const auth =
    config.user === undefined ? undefined : { user: config.user, pass: config.password ?? "" };
  return createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth,
    connectionTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}

/** Wraps a transport. Errors are replaced by a generic message so SMTP details never reach callers. */
export function createNodemailerSender(
  transport: Pick<Transporter, "sendMail">,
  from: string,
): EmailSender {
  return {
    async send(message) {
      try {
        await transport.sendMail({
          from,
          to: message.to,
          subject: message.subject,
          text: message.text,
        });
      } catch {
        throw new Error("email delivery failed");
      }
    },
  };
}
