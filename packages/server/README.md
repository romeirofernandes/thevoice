# @thevoice/server

a part of [the voice](https://github.com/romeirofernandes/thevoice), a developer-owned voice framework for React apps.

see the repository for the integration guide, source distribution setup, provider configuration, and execution policy. MIT licensed.

## local backend

in the repository, `apps/web/server.ts` mounts the reusable Hono API at `/api/voice`. run `npm run dev` from the workspace root to start it on port 8787 alongside the frontend on port 5173. the browser talks to the API through Vite's proxy.

there are two processing endpoints: `/transcribe` accepts recorded audio, and `/plan` accepts a text request plus allowed application context. the host application supplies authentication, allowed origins, and provider credentials. the browser SDK executes UI actions; this backend does not remotely take over the browser.
