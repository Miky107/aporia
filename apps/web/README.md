# @aporia/web

React + Vite + xstate client for the Aporia API.

## Local development

The web app reaches the API through the Vite dev proxy: `/api/*` is forwarded to `http://localhost:8787` with the `/api` prefix stripped.

1. Start the API on port 8787 with the in-memory store (no database needed):

   ```sh
   PORT=8787 APORIA_PROFILE=local APORIA_PERSISTENCE=memory pnpm --filter @aporia/api dev
   ```

2. Mint a development token (printed to stdout; `--sub`, `--tenant` and `--ttl` are optional):

   ```sh
   pnpm --silent --filter @aporia/api mint-dev-token
   ```

3. Save it as `VITE_API_TOKEN` in `apps/web/.env.local` (gitignored; see `.env.example`):

   ```sh
   VITE_API_TOKEN=<token from step 2>
   ```

4. Start the web app:

   ```sh
   pnpm --filter @aporia/web dev
   ```

The token is sent as `Authorization: Bearer` on API requests and as an `access_token` query parameter on the event stream, because `EventSource` cannot set headers. Vite inlines `VITE_API_TOKEN` into the bundle, so it is for local development only. Tokens expire (default 8h); mint a new one and restart `vite` when the API starts returning 401.
