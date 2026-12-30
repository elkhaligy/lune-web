# Lune Backend — Agent Instructions

Canonical rules for any AI agent or harness working in `backend/` (Node 24 + TypeScript). `CLAUDE.md` symlinks to this file.
Adapted from `jeraan-api`'s strict 3-tier discipline for Lune's lightweight Hono + SQLite backend.

**Readability and logical flow come first.** Name everything for what it is, and lay out code, files, and docs top-to-bottom in execution order.

---

## Project Identity & Stack

- **Name**: Lune Backend — single lightweight container (`256M` RAM, SQLite on named volume `lune-data`).
- **Runtime**: Node 24 (`>=24`), native TypeScript (`.ts` imports, strict mode, no build step).
- **HTTP**: Hono + `@hono/node-server` + Zod + `hono-rate-limiter`.
- **Data**: SQLite (`better-sqlite3`, WAL mode) via Drizzle ORM + migrations in `drizzle/`.
- **Auth**: Google OAuth via `better-auth` (isolated in `repositories/authRepository.ts`), HttpOnly cookies + Bearer tokens, synced `user_preferences`.
- **AI**: OpenAI-compatible `openai` SDK with ordered provider fallback chain (`AI_*` primary → `AI_FALLBACK_1_*` → `AI_FALLBACK_2_*` … or `AI_PROVIDERS_JSON`).

---

## Layout & Hard Boundaries

```text
src/
  api/                  # Layer 1: HTTP — app.ts, requests/, responses/, mapping/, middleware/
  services/             # Layer 2: Business logic — *Service.ts, common/ (Result, AppError, ErrorCodes, Clock, hashing, tokenBudget), inputs/, outputs/, prompts/
  repositories/         # Layer 3: Data & external providers — *Repository.ts, db/ (schema, database, UnitOfWork), rows/
  config.ts             # Environment parsing & validation
  server.ts             # Composition root wiring repositories -> services -> api
  main.ts               # Entrypoint & graceful SIGINT/SIGTERM shutdown
tests/                  # architecture.test.ts, translationService.test.ts, api.test.ts
drizzle/                # Generated SQLite migrations (run `npm run db:generate` after editing schema.ts)
```

### Layer boundary table

| Boundary | What crosses | Owner | Naming |
|---|---|---|---|
| HTTP → `api/` | JSON body | `api/requests/` | `*Request` |
| `api/` → `services/` | Caller intent | `services/inputs/` | `*Input` |
| `services/` → `api/` | Result payload or `AppError` | `services/outputs/` | `Result<*Output>` |
| `api/` → HTTP | JSON | `api/responses/` | `*Response` |
| `services/` → `repositories/` | IDs, primitives, rows | `repositories/rows/` | `*Row` / `*Config` |
| `repositories/` → `services/` | Read-only rows or `null` | `repositories/rows/` | `*Row` / `null` |

### Non-negotiable invariants

1. **One-way dependencies**: `api → services → repositories` (enforced by `src/tests/architecture.test.ts`).
   - No `*Service.ts` imports another `*Service.ts`.
   - No repository imports `services/` or `api/`.
   - Only `repositories/db/` touches `better-sqlite3`; only `repositories/translationModelRepository.ts` touches `openai`; only `repositories/authRepository.ts` touches `better-auth`; only `api/` touches `hono` and `hono-rate-limiter`.
2. **Thin entry points**: Route handlers in `api/app.ts` hold no business logic — validate `*Request`, map to `*Input`, call one service method, map `Result<*Output>` to `*Response` or `ErrorResponse`. Services own every business rule, cache/dedupe check, token cap, and atomic transaction (`UnitOfWork`).
3. **Result vs exceptions**: Expected failures return `err(ErrorCodes.*, message)` in `Result<T>` (`services/common/result.ts`). Never `throw` inside `services/` (enforced by `architecture.test.ts`). Missing DB rows return `null`.
4. **Mapping & isolation**: `api/mapping/` maps `*Request → *Input`, `*Output → *Response`, and `AppError → HTTP status`. Services map `*Input ↔ *Row ↔ *Output`. Repositories never map to API or service types.
5. **Naming & hygiene**:
   - Top-level service files end in `Service.ts`; top-level repository files end in `Repository.ts`.
   - Async methods end in `Async` (`translateSongAsync`, `lookupWordAsync`, `completeJsonAsync`).
   - Prefer explicit null checks (`x != null`, `x == null`).
   - Never log raw song lyrics, personal data, or API keys. Structured JSON request logs emit `{ requestId, method, path, status, durationMs, cache?, errorCode? }`.
6. **AI provider & privacy rules**:
   - Never hardcode provider URLs, keys, or models in source code; read everything from `config.ts`.
   - Send only `{ title, artist, lines }` or `{ word, line, prevLine, nextLine, songLanguage }` to AI providers — never user identifiers, Spotify tokens, or IP addresses.
   - Store hashed client IPs (`hashAddress`) in `ai_usage`, never raw IPs.

---

## Error Code Registry

| Code | HTTP | Meaning |
|---|---|---|
| `INVALID_REQUEST` | `400` | Request JSON failed Zod validation |
| `UNAUTHORIZED` | `401` | Endpoint requires a signed-in Google session |
| `RATE_LIMITED` | `429` | Per-IP minute rate limit exceeded |
| `DAILY_LIMIT_REACHED` | `429` | Global or per-user/IP daily weighted token cap reached (cached items still succeed) |
| `TRANSLATION_FAILED` | `502` | Unexpected translation failure |
| `AUTH_UNAVAILABLE` | `503` | Google sign-in env vars are not configured on the server |
| `AI_UNAVAILABLE` | `503` | No AI provider configured, or every provider in the fallback chain failed |

---

## Verification (Every Change)

```bash
cd backend
npm run typecheck
npm test
```

If `src/repositories/db/schema.ts` changed, run `npm run db:generate` and commit the migration in `drizzle/`.
All checks (including `src/tests/architecture.test.ts`) must pass before a change is done. Never weaken architecture tests to make code pass.
