export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

/** Outbound mail for account flows (verification, password reset). Adapters never log message bodies. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}
