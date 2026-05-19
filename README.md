# Hermes Agent Demo

Two Next.js pages backed by Hermes as the agent middle layer:

- `/chat` sends plain chat turns through the local Next API route.
- `/tools` streams Hermes Responses API events and renders tool progress in a timeline.

The browser calls this app at `/api/hermes`; the Next route calls Hermes' OpenAI-compatible API server. This keeps the Hermes API key server-side.

## Hermes Setup

Enable the Hermes API server in `~/.hermes/.env`:

```bash
API_SERVER_ENABLED=true
API_SERVER_KEY=change-me-local-dev
```

Restart Hermes Gateway:

```bash
hermes gateway
```

Hermes should report:

```txt
[API Server] API server listening on http://127.0.0.1:8642
```

Then start this demo:

```bash
pnpm dev
```

Optional app env overrides:

```bash
HERMES_API_BASE_URL=http://127.0.0.1:8642/v1
HERMES_API_KEY=change-me-local-dev
```
