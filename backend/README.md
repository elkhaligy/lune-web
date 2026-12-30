# Lune Backend

Lightweight Node 24 + Hono + Drizzle + SQLite backend for Lune Web, structured with `jeraan-api`'s strict 3-tier discipline (`api → services → repositories`). Read [`AGENTS.md`](AGENTS.md) before changing backend code.

- **Whole-song context-aware translation** (`POST /v1/translations/song`) with strict 1:1 line alignment, dialect recognition (Egyptian/Levantine Arabic, French slang, Russian idioms), and shared SQLite caching by lyrics hash.
- **Contextual word lookup** (`POST /v1/translations/word`) returning the meaning in that lyric line plus base lemma, part of speech, and short idiom/slang note.
- **Ordered AI provider fallback chain** (`AI_PROVIDERS_JSON`, or indexed `AI_*` / `AI_FALLBACK_1_*`) for any OpenAI-compatible endpoint (MartLLM, Google AI Studio, Groq, OpenRouter, OpenAI, etc.).
- **Cost & abuse guardrails**: per-IP rate limiting, in-flight deduplication, atomic SQLite cache + usage writes (`UnitOfWork`), structured JSON logging, and global + per-IP daily weighted token caps.

## Local Development

```bash
npm ci --ignore-scripts
cp .env.example .env   # add AI_API_KEY (and optional fallbacks)
npm run dev
```

## Checks

```bash
npm run typecheck
npm test
npm run db:generate    # after changing src/repositories/db/schema.ts
```

## API

| Call | Input → Output |
|---|---|
| `GET /health` | → `{ ok, authConfigured, aiConfigured, providers }` |
| `POST /api/auth/sign-in/social` | `{ provider: "google", callbackURL }` → Google OAuth redirect URL |
| `POST /api/auth/sign-out` | → signs out the session |
| `GET /v1/me` | → `{ user, preferences: { targetLanguage, spotifyClientId } }` |
| `PUT /v1/me/preferences` | `{ targetLanguage?, spotifyClientId? }` → saved preferences |
| `POST /v1/translations/song` | `{ title, artist, targetLanguage?, lines }` → `{ sourceLanguage, dialect, translations, cached, provider }` |
| `POST /v1/translations/word` | `{ word, line, prevLine?, nextLine?, songLanguage?, targetLanguage? }` → `{ meaning, lemma, partOfSpeech, note, cached, provider }` |
