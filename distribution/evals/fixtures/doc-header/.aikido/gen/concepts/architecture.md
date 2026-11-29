# Architecture

> Version: 1.0 | Status: active | Last Check: 2026-10-01

Nami is an HTTP API (`src/api.ts`) and a queue worker (`src/worker.ts`).
Sessions expire after the **session timeout** (30 minutes, see [sessions](../techniques/sessions.md)).
The response cache uses a **cache key** built from tenant and route.

See also: [techniques](../techniques/index.md)
