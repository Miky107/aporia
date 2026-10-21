import { DomainError, invalid, notFound } from "../domain/errors.js";
import {
  renamed,
  sortByRecentActivity,
  withLang,
  type Thread,
  type ThreadState,
} from "../domain/thread/thread.js";
import type { Logger } from "../ports/observability.js";
import type { ThreadRepository } from "../ports/repositories.js";
import type { Clock } from "../ports/runtime.js";
import type { ThreadModeAnnouncer } from "./thread-mode-events.js";
import type { StanceChoice, ThreadStances } from "./thread-stances.js";

export const SEARCH_DEFAULT_LIMIT = 50;
export const SEARCH_MAX_LIMIT = 200;

export interface CreateThreadInput {
  readonly ownerId: string;
  readonly goal: string;
  readonly lang: string | undefined;
}

export interface ThreadSearchInput {
  readonly query: string;
  readonly state?: ThreadState | undefined;
  readonly limit?: number | undefined;
}

/** A partial update. Omitted members are left as they are. */
export interface ThreadPatch {
  readonly title?: string | undefined;
  readonly lang?: string | undefined;
  /** The person's stance, sticky until they change it again; `auto` hands it back to inference. */
  readonly mode?: StanceChoice | undefined;
}

export interface ThreadService {
  create(input: CreateThreadInput): Promise<Thread>;
  list(ownerId: string, state: ThreadState | undefined): Promise<readonly Thread[]>;
  require(ownerId: string, threadId: string): Promise<Thread>;
  rename(ownerId: string, threadId: string, title: string): Promise<Thread>;
  /** Changes the title, the language and/or the stance. Archived threads are read-only and conflict. */
  updateThread(ownerId: string, threadId: string, patch: ThreadPatch): Promise<Thread>;
  /** Sets the language from the first learner turn. A thread that already has one keeps it. */
  adoptLang(ownerId: string, threadId: string, lang: string): Promise<Thread>;
  /** Full-text match: every query word must occur in the title or the rolling summary. Most recently active first. Blank finds nothing. */
  search(ownerId: string, input: ThreadSearchInput): Promise<readonly Thread[]>;
  archive(ownerId: string, threadId: string): Promise<Thread>;
  /** Restores an archived thread to the list with its content. An active thread comes back unchanged. */
  unarchive(ownerId: string, threadId: string): Promise<Thread>;
}

export interface ThreadServiceDeps {
  readonly threads: ThreadRepository;
  readonly logger: Logger;
  readonly clock: Clock;
  /** Absent where no tutor runs (some tests): a stance change is then refused. */
  readonly stances?: ThreadStances | undefined;
  /** Tells the thread's other tabs about a stance the person picked; absent where nothing streams. */
  readonly modes?: ThreadModeAnnouncer | undefined;
}

function limitOf(limit: number | undefined): number {
  const value = limit ?? SEARCH_DEFAULT_LIMIT;
  if (!Number.isInteger(value) || value < 1 || value > SEARCH_MAX_LIMIT) {
    throw invalid(`limit must be an integer from 1 to ${String(SEARCH_MAX_LIMIT)}`);
  }
  return value;
}

async function requireThread(
  threads: ThreadRepository,
  ownerId: string,
  threadId: string,
): Promise<Thread> {
  const thread = await threads.findById(ownerId, threadId);
  if (thread === undefined) throw notFound("thread");
  return thread;
}

/** A thread that accepts edits. An archived thread keeps its content and refuses changes (ADR-024). */
async function requireActive(
  threads: ThreadRepository,
  ownerId: string,
  threadId: string,
): Promise<Thread> {
  const thread = await requireThread(threads, ownerId, threadId);
  if (thread.state === "archived") throw new DomainError("conflict", "thread is archived");
  return thread;
}

async function listFor(
  threads: ThreadRepository,
  ownerId: string,
  state: ThreadState | undefined,
): Promise<readonly Thread[]> {
  return sortByRecentActivity(
    await threads.listByOwner(ownerId, state === undefined ? undefined : { state }),
  );
}

async function createThread(
  threads: ThreadRepository,
  logger: Logger,
  { ownerId, goal, lang }: CreateThreadInput,
): Promise<Thread> {
  const thread = await threads.create({ ownerId, goal: goal.trim(), lang: lang ?? null });
  logger.info({ ownerId, threadId: thread.id, mode: thread.mode }, "thread.created");
  return thread;
}

/** Title and language are thread fields; a stance goes to the tutor, which keeps it until the person changes it. */
async function patchThread(
  { threads, logger, clock, stances, modes }: ThreadServiceDeps,
  ownerId: string,
  threadId: string,
  patch: ThreadPatch,
): Promise<Thread> {
  const thread = await requireActive(threads, ownerId, threadId);
  if (patch.mode !== undefined && stances === undefined)
    throw invalid("the stance cannot be changed here");
  const titled = patch.title === undefined ? thread : renamed(thread, patch.title, clock.now());
  const next =
    patch.lang === undefined ? titled : { ...titled, lang: patch.lang, updatedAt: clock.now() };
  const updated = await threads.update(ownerId, next);
  if (patch.mode === undefined || stances === undefined) return updated;
  await stances.choose(threadId, patch.mode);
  logger.info({ ownerId, threadId, mode: patch.mode }, "thread.mode_chosen");
  const chosen = await requireThread(threads, ownerId, threadId);
  await modes?.announce(chosen, thread);
  return chosen;
}

/** Thread lifecycle events (ADR-024) are logged by name; they are not stored as session events, which need a session. */
export function createThreadService(deps: ThreadServiceDeps): ThreadService {
  const { threads, logger } = deps;
  const require = (ownerId: string, threadId: string): Promise<Thread> =>
    requireThread(threads, ownerId, threadId);
  const rename = async (ownerId: string, threadId: string, title: string): Promise<Thread> => {
    await requireActive(threads, ownerId, threadId);
    return threads.rename(ownerId, threadId, title);
  };
  const updateThread = (ownerId: string, threadId: string, patch: ThreadPatch): Promise<Thread> =>
    patchThread(deps, ownerId, threadId, patch);
  const adoptLang = async (ownerId: string, threadId: string, lang: string): Promise<Thread> => {
    const thread = await require(ownerId, threadId);
    if (thread.lang !== null) return thread;
    return threads.update(ownerId, withLang(thread, lang));
  };
  const search = async (ownerId: string, input: ThreadSearchInput): Promise<readonly Thread[]> => {
    const limit = limitOf(input.limit);
    const query = input.query.trim();
    if (query.length === 0) return [];
    return threads.search(ownerId, { query, state: input.state, limit });
  };
  const archive = async (ownerId: string, threadId: string): Promise<Thread> => {
    const thread = await require(ownerId, threadId);
    if (thread.state === "archived") return thread;
    const archived = await threads.archive(ownerId, threadId);
    logger.info({ ownerId, threadId }, "thread.archived");
    return archived;
  };
  const unarchive = async (ownerId: string, threadId: string): Promise<Thread> => {
    const thread = await require(ownerId, threadId);
    if (thread.state !== "archived") return thread;
    const restored = await threads.unarchive(ownerId, threadId);
    logger.info({ ownerId, threadId }, "thread.unarchived");
    return restored;
  };
  return {
    create: (input) => createThread(threads, logger, input),
    list: (ownerId, state) => listFor(threads, ownerId, state),
    require,
    rename,
    updateThread,
    adoptLang,
    search,
    archive,
    unarchive,
  };
}
