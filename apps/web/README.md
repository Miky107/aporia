# @aporia/web

React + Vite + xstate client for the Aporia API.

## Local development

The web app reaches the API through the Vite dev proxy: `/api/*` is forwarded to `http://localhost:8787` with the `/api` prefix stripped.

1. Start the API on port 8787 with the in-memory store (no database needed):

   ```sh
   PORT=8787 APORIA_PROFILE=local APORIA_PERSISTENCE=memory pnpm --filter @aporia/api dev
   ```

2. Start the web app:

   ```sh
   pnpm --filter @aporia/web dev
   ```

3. Open the app and sign in at `/login`. No token goes into the environment; `.env.example` lists no required variables.

Authentication uses an opaque session cookie. The API sets `__Host-aporia_session` as an HTTP-only cookie on sign-in, and every API request, including the event stream, sends it with `credentials: "include"`. The web app never reads, stores or sends a token, so there is no `VITE_API_TOKEN` and no `access_token` query parameter. When requests return 401, sign in again.
