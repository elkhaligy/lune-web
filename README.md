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
