# Lune Web

Synced Spotify lyrics with English translations, French word lookup, saved words, and in-app Spotify playlist browsing — built for learning a language from songs.

## Project Structure

```text
lune-web/
├── web/        React + TypeScript + Vite frontend (layered Zustand BLoC)
├── backend/    Upcoming lightweight backend (tokens, saved words sync)
└── docs/       Design & motion guidelines
```

## Quick Start (Web)

```bash
cd web
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Connect your Spotify Developer app (redirect URI `http://127.0.0.1:5173/callback`) or click **Try demo song**.

## Checks

```bash
cd web
npm run lint
npm test
npm run build
```

## Planned Features

- **Backend sync & session storage** — lightweight backend (`backend/`) to store encrypted Spotify refresh tokens and sync saved words across devices.
- **Sync to Cahier de français** — push saved lyric vocabulary directly into [Cahier de français](https://github.com/elkhaligy/french-practice) for listening, speaking, writing drills, and spaced repetition instead of duplicating flashcards in Lune.
- **Context-aware definitions & grammar** — backend-cached word lookup using the full lyric line to show contextual meaning (including idioms), base lemma, part of speech, and gender.

