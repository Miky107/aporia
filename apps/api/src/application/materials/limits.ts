/** Caps for study material intake, ingestion and search (ADR-042). Changing one is a product decision, not a tuning knob. */

/** Largest accepted upload or URL body, in bytes. Enforced while streaming, never after buffering. */
export const MATERIAL_MAX_BYTES = 25 * 1024 * 1024;
/** Leading bytes read before the upload is written, used for type sniffing. */
export const MATERIAL_SNIFF_BYTES = 4096;
export const MATERIAL_TITLE_MAX = 200;
export const MATERIAL_LIST_MAX = 100;
export const MATERIAL_SEARCH_QUERY_MAX = 500;

export const URL_MAX_REDIRECTS = 3;
export const URL_TIMEOUT_MS = 15_000;

export const GIT_MAX_FILES = 300;
export const GIT_MAX_FILE_BYTES = 256 * 1024;
export const GIT_MAX_BUNDLE_BYTES = 8 * 1024 * 1024;
export const GIT_TIMEOUT_MS = 60_000;

export const INGEST_EMBED_BATCH = 32;
/** Reciprocal rank fusion constant (Cormack et al. 2009). */
export const SEARCH_RRF_K = 60;
/** Rows taken from each search leg before fusion. */
export const SEARCH_LEG_LIMIT = 50;
/** Most sealed vectors opened per query. Beyond this the embedding leg covers only the newest materials. */
export const SEARCH_SCAN_LIMIT = 5000;
