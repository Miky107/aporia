export interface ErasureReport {
  // Rows removed per derived table.
  readonly deleted: Readonly<Record<string, number>>;
  // Events and moments are append-only: their sealed payloads become unreadable once the key is shredded.
  readonly shredded: boolean;
}

// Rows removed from the auth schema for one account (ADR-037, ADR-025).
export interface AuthErasureReport {
  readonly sessions: number;
  readonly personalTokens: number;
  readonly oneTimeTokens: number;
  readonly oauthIdentities: number;
  readonly credentials: number;
  readonly account: number;
}

export interface AccountErasureInput {
  readonly erasureId: string;
  readonly userId: string;
  // Keyed hash of the scope and target, written to the audit row at completion (no user identifiers).
  readonly scopeHash: string;
  readonly now: Date;
}

export type AccountErasureOutcome =
  // The audit row is not pending for this account (cancelled, completed, or not found): nothing was touched.
  | { readonly status: "skipped" }
  | {
      readonly status: "completed";
      // Counts only, keyed by table (learner-side and account-side tables, plus auth.* counts).
      readonly deleted: Readonly<Record<string, number>>;
      // Blob keys of the account's export bundles. The caller deletes them after commit.
      readonly blobKeys: readonly string[];
      // True when the account had a learner whose key was shredded after commit.
      readonly shredded: boolean;
    };

export interface ThreadErasureInput {
  readonly erasureId: string;
  readonly userId: string;
  readonly threadId: string;
  // Keyed hash of the scope and target, written to the audit row at completion (no user identifiers).
  readonly scopeHash: string;
  readonly now: Date;
}

// Counts only, keyed by table. Thread erasure never shreds the learner's key: the other threads' events still need it.
export type ThreadErasureOutcome =
  | { readonly status: "skipped" }
  | { readonly status: "completed"; readonly deleted: Readonly<Record<string, number>> };

// Thrown when rows that cannot be deleted yet still reach the account (append-only tables without a privileged path).
// The transaction is rolled back and the job retries.
export class ErasureBlocked extends Error {
  readonly blocker: string;

  constructor(blocker: string) {
    super(`erasure blocked: ${blocker}`);
    this.name = "ErasureBlocked";
    this.blocker = blocker;
  }
}

export interface ErasureRepository {
  // Deletes every derived row of the learner (graph, mastery, frontier, cursor, pins, evidence, AI invocations,
  // embeddings) and crypto-shreds the learner's key. Without a real cipher the append-only event payloads and
  // moment specs remain readable; a privileged purge job is required for that case (documented in README).
  eraseLearner(learnerId: string): Promise<ErasureReport>;
  // eraseLearner for the learner that belongs to an account. learner.learners.id and auth.users.id are different keys, so a
  // caller that holds an account id must come through here and not pass it to eraseLearner. Nothing to erase is an empty report.
  eraseLearnerOfAccount(userId: string): Promise<ErasureReport>;
  // Deletes every auth.* row of the account, children first and auth.users last, in one transaction under the
  // account's user scope (app.user_id). Other accounts are untouched.
  eraseAuthAccount(userId: string): Promise<AuthErasureReport>;
  // Erases the whole account (ADR-025): every user-owned and learner-owned row, provider credentials included, plus
  // the auth rows, in one transaction that carries both app.user_id and app.learner_id. Throws ErasureBlocked
  // without deleting anything when append-only rows still reach the account.
  eraseAccount(input: AccountErasureInput): Promise<AccountErasureOutcome>;
  // Purges one thread (ADR-025): its events, moments, dependent rows and the thread row, under the account's pending
  // thread tombstone. Other threads, other learners and the account are untouched. Skipped when the tombstone is not
  // pending for this account and thread.
  purgeThread(input: ThreadErasureInput): Promise<ThreadErasureOutcome>;
  // Rows-only thread purge with no tombstone, mirroring eraseLearner for the persistence port.
  eraseThreadRows(userId: string, threadId: string): Promise<Readonly<Record<string, number>>>;
}
