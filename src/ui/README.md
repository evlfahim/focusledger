# src/ui

Local web UI (plain Node `http` server, no framework). Serves the one-page Today view on localhost.

## Run

```sh
npm run build
npm run serve            # http://127.0.0.1:4173/
# or: focusledger serve --port 4173
```

## Endpoints

- `GET /` — Today page (HTML)
- `GET /api/today` — plan + next action + proofs (JSON)
- `GET /api/next` — winner + ranking (JSON)
- `GET /api/proofs` — all proofs (JSON)
- `POST /api/done` — body `{ "id": "<actionId>", "proof": "<text>" }` → stores proof, marks task done
- `GET /healthz` — health check

The core library in `src/core` is UI-agnostic; this server is a thin wrapper.
