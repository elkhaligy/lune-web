<div align="center">

<img src="docs/demo.gif" width="720" alt="Animated drawing of Lune: a French line lighting up word by word, on a desktop card and a phone">

# Lune Web

A Spotify client for learning any language from songs: synced lyrics with English translations, multi-language word lookup, right-to-left Arabic lyrics and glow, saved words and playlist browsing.

**[lune.elkhaligy.net](https://lune.elkhaligy.net)** · [Desktop app](https://github.com/elkhaligy/lune)

</div>

## Architecture

A layered BLoC design on React and Zustand: the screen sends events, a bloc runs them and hands back new state.

```mermaid
flowchart LR
    screens --> blocs --> services --> repositories --> sources["api, storage"]
    screens --> components
    blocs --> repositories
    blocs --> devices
```

| Layer in `web/src` | Its one job |
| --- | --- |
| `screens` | Connect blocs to components. No decisions |
| `components` | Draw props and report presses. Never touch a bloc |
| `blocs` | Hold state and run the steps of an event in order |
| `services` | The rules: lyrics matching, LRC parsing, word timing, palette maths |
| `repositories` | Find, cache and save models |
| `api`, `storage` | Talk to Spotify, LRCLIB, Google Translate and browser storage |
| `devices` | Browser features: animation frames, OAuth redirects, canvas, reduced motion |
| `models`, `theme` | Shared types and design tokens |

The boundaries are checked, not just written down:

- [`architecture.test.ts`](web/src/architecture.test.ts) fails when a file imports a layer or package its layer may not, or when one bloc uses another. Blocs share data only through repositories.
- [`.oxlintrc.json`](web/.oxlintrc.json) keeps `window`, `fetch`, `localStorage` and other browser globals inside `devices`, `api`, `storage` and `main.tsx`.
- Sign-in uses Spotify's PKCE flow, so the app holds no client secret.

The full rules are in [`web/ARCHITECTURE.md`](web/ARCHITECTURE.md).

## Project Structure

```text
lune-web/
├── web/          React + TypeScript + Vite frontend (layered Zustand BLoC)
├── backend/      Node 24 + Hono + Drizzle + SQLite translation & cache backend
├── compose.yaml  Dokploy deployment stack (frontend + backend)
└── docs/         Design & motion guidelines
```

## Quick Start

```bash
# Frontend
cd web
npm install
npm run dev

# Backend (optional — frontend falls back to Google Translate when VITE_API_URL is unset)
cd backend
npm install
cp .env.example .env   # add AI_API_KEY (e.g. Google AI Studio free tier) + optional fallbacks
npm run dev
```

Open `http://127.0.0.1:5173`. Connect your Spotify Developer app (redirect URI `http://127.0.0.1:5173/callback`) or click **Try demo song**.

## Checks

```bash
cd web && npm run lint && npm test && npm run build
cd backend && npm run typecheck && npm test
```

## Planned Features

- **Backend sync & session storage**: lightweight backend (`backend/`) to store encrypted Spotify refresh tokens and sync saved words across devices.
- **Sync to Cahier de français**: push saved lyric vocabulary directly into [Cahier de français](https://github.com/elkhaligy/french-practice) for listening, speaking, writing drills, and spaced repetition instead of duplicating flashcards in Lune.
- **Context-aware definitions & grammar**: backend-cached word lookup using the full lyric line to show contextual meaning (including idioms), base lemma, part of speech, and gender.

