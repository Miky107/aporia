// The job or erasure in flight is remembered here, so a reload shows it at once, even after the sessions were revoked.
const EXPORT_KEY = "aporia.privacy.export";
const ERASURE_KEY = "aporia.privacy.erasure";

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What a reload needs to show a pending erasure even after the sessions were revoked. */
export interface StoredErasure {
  readonly id: string;
  readonly graceUntil: string;
}

function safeStorage(storage: KeyValueStorage | undefined): KeyValueStorage | null {
  try {
    return storage ?? window.localStorage;
  } catch {
    return null;
  }
}

function read(key: string, storage?: KeyValueStorage): string | null {
  try {
    return safeStorage(storage)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null, storage?: KeyValueStorage): void {
  try {
    const target = safeStorage(storage);
    if (value === null) {
      target?.removeItem(key);
    } else {
      target?.setItem(key, value);
    }
  } catch {
    // Storage may be full or blocked; the page still works, it only forgets across reloads.
  }
}

export function readExportId(storage?: KeyValueStorage): string | null {
  const id = read(EXPORT_KEY, storage);
  return id === "" ? null : id;
}

export function writeExportId(id: string | null, storage?: KeyValueStorage): void {
  write(EXPORT_KEY, id, storage);
}

function isStoredErasure(value: unknown): value is StoredErasure {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    typeof Reflect.get(value, "id") === "string" &&
    typeof Reflect.get(value, "graceUntil") === "string"
  );
}

export function readErasure(storage?: KeyValueStorage): StoredErasure | null {
  const raw = read(ERASURE_KEY, storage);
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    return isStoredErasure(value) ? { id: value.id, graceUntil: value.graceUntil } : null;
  } catch {
    return null;
  }
}

export function writeErasure(erasure: StoredErasure | null, storage?: KeyValueStorage): void {
  write(
    ERASURE_KEY,
    erasure === null ? null : JSON.stringify({ id: erasure.id, graceUntil: erasure.graceUntil }),
    storage,
  );
}
