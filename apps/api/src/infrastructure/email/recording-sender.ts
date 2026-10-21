import type { EmailMessage, EmailSender } from "../../ports/email.js";

export interface RecordingEmailSender extends EmailSender {
  readonly sent: readonly EmailMessage[];
  /** Most recent message addressed to `address` (case-insensitive). */
  lastTo(address: string): EmailMessage | undefined;
}

/** In-memory sender for tests and local development. Keeps every message in order. */
export function createRecordingEmailSender(): RecordingEmailSender {
  const sent: EmailMessage[] = [];
  return {
    sent,
    send(message) {
      sent.push(message);
      return Promise.resolve();
    },
    lastTo(address) {
      const wanted = address.toLowerCase();
      return [...sent].reverse().find((message) => message.to.toLowerCase() === wanted);
    },
  };
}
