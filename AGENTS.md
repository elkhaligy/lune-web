# Lune Web

Standalone web companion for Lune: synced Spotify lyrics with English translations, multi-language word lookup (French, Russian, Arabic and more), Arabic RTL lyrics and singing glow, saved words, and Spotify playlist browsing.

`CLAUDE.md` symlinks to this file.

## Layout

- `web/` — React + TypeScript + Vite frontend with strict layered Zustand BLoC architecture. Read [`web/AGENTS.md`](web/AGENTS.md) and [`web/ARCHITECTURE.md`](web/ARCHITECTURE.md) before changing frontend code.
- `backend/` — Node 24 + TypeScript + Hono + Drizzle + SQLite backend with strict 3-tier architecture (`api → services → repositories`). Read [`backend/AGENTS.md`](backend/AGENTS.md) and [`backend/README.md`](backend/README.md) before changing backend code.
- `compose.yaml` — Dokploy production stack (`frontend` + `backend` + `lune-data` volume).
- `docs/design/motion.md` — Shared Lune motion principles.

## Rules

- Keep `web/` and `backend/` strictly layered and testable.
- **Nothing appears instantly in `web/`:** every page/screen, step transition, popover, toast/notice, and error state must enter with a deliberate GPU-composited animation and respect `prefers-reduced-motion` (see [`web/AGENTS.md`](web/AGENTS.md)).
- Never commit real song lyrics, personal details, Spotify tokens/keys, or `.env` files. The one exception is `docs/demo.gif`, the README's demo picture.
- Use Conventional Commits (max 72 characters).

## Verification

```bash
cd web && npm run lint && npm test && npm run build
cd backend && npm run typecheck && npm test
```

## Procedural skills

| When the task is | Load skill |
|---|---|
| Planning or rethinking a feature or screen | `plan-feature` |
| Building or changing a feature | `implement-feature` |
| Creating, naming, or reviewing GitHub workflows | `github-workflows` |
