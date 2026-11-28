# Retries

> Version: 1.0 | Status: active | Source Refs: src/worker.ts | Last Check: 2026-10-01

The worker retries a job up to `retryLimit` = 3 times with exponential backoff.
