/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dev-only bearer token for the local API, set in apps/web/.env.local. Vite inlines it, so never set it for a production build. */
  readonly VITE_API_TOKEN?: string;
}
