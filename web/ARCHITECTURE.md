# Architecture

## The idea

A screen sends events and draws state. A bloc receives the events, does things, and gives
the new state back.

```
          event
 screen ─────────► bloc ──► services, data, devices
    ▲                │
    └────────────────┘
          state
```

This is the BLoC pattern. A bloc is written with Zustand, and sending an event is calling one
of its functions.

**Example:** the listener right-clicks a word in the current lyric line.

| Step | Who | Does |
|---|---|---|
| 1 | type 2 component (`SungText`) | notices the right click (or long press) and calls `onWordTap(token, rect, true)` |
| 2 | screen (`PlayerScreen`) | pauses playback if needed and calls `wordsBloc.lookUpWord(...)` |
| 3 | bloc (`wordsBloc`) | cleans the word via `wordService`, asks `translationRepository`, emits each meaning as it arrives |
| 4 | screen (`PlayerScreen`) | redraws: the floating word card appears over the lyrics |

## Layers

| Layer | Its one job | Never | May use |
|---|---|---|---|
| **screens** (types 1 and 3) | Connect blocs to components of type 2 | decides or calculates | blocs, components, models, theme |
| **components** (type 2) | Draw their props and report presses | knows where its props come from or touches blocs | other components of type 2, models, theme |
| **blocs** | Hold the state, and run the steps of an event in order | draws, knows React, or deals with another bloc | services, repositories, devices, models |
| **services** | Know the rules: lyrics matching, LRC parsing, word timing, palette math, word cleaning | keeps state, saves, or touches the browser | repositories (only to look things up), models |
| **repositories** | Find, cache and save models (`find…`, `save…`, `watch…`) | decides anything | sources (`api/`, `storage/`), models |
| **sources** (`api/`, `storage/`) | Talk to Spotify, LRCLIB, Google Translate, and browser storage | knows about blocs or UI | models |
| **devices** | Browser features: animation frames, PKCE crypto, URL/OAuth redirects, canvas sampling, file downloads, reduced motion | knows about lyrics or Spotify | models |

`models` and `theme` are shared value/token folders, not runtime layers. `main.tsx` starts the
blocs, and `App.tsx` switches between `SetupScreen` and `PlayerScreen`.

**Where does it go?**

| Question | Layer |
|---|---|
| How does it look or animate? | component of type 2 (`components/`) |
| Which data goes to which component? | screen (`screens/`) |
| What happens, and in what order? | bloc (`blocs/`) |
| What is the rule or calculation? | service (`services/`) |
| Where is it fetched or cached? | repository (`repositories/`) + `api/` or `storage/` |
| How does the browser do it? | device (`devices/`) |

## Blocs

| Bloc | Belongs to | Lives |
|---|---|---|
| `authBloc` | Spotify developer client ID, PKCE OAuth flow, demo mode | the whole visit |
| `playbackBloc` | Current track, play/pause, smooth interpolated position, volume, cover palette | while connected or in demo |
| `lyricsBloc` | Fetching, caching, translating lyrics, active line, word fill progress, looping, manual scroll | while connected or in demo |
| `wordsBloc` | Word lookup card, saved words list, My Words overlay, `.txt` export | while connected or in demo |

- One bloc is one file in `src/blocs/`: `<name>Bloc.ts` with its state and event handlers.
- A bloc's state has three parts: `screenData`, `formInput` (when applicable), and `uiState`
  with an explicit `status`.
- Blocs never call or subscribe to each other. They share live data through repositories
  (`playbackRepository`'s `watchTrack` / `watchPlayback`, `savedWordsRepository`'s
  `watchSavedWords`), using `repositories/watchers.ts` (private to repositories). The screen
  only emits user events to blocs and renders the state they emit.

## Components

| Type | What it is | Gets its data from | Sends presses to | Lives in |
|---|---|---|---|---|
| **1** | a screen | its blocs, one or several | its blocs | `src/screens/` |
| **2** | a component without a bloc | its parent, as props | its parent, through callbacks | `src/components/`, `src/screens/*/components/` |
| **3** | a child of a type 1 that has its own bloc | its blocs | its blocs | `src/screens/` |

## What checks this

| Check | Fails when |
|---|---|
| `src/architecture.test.ts` | a file uses a layer or package its layer may not, a bloc uses another bloc, a repository uses `on…`/`subscribe…`, or anything calls `.subscribe(` on a bloc |
| `.oxlintrc.json` | browser globals (`window`, `document`, `fetch`, `localStorage`, `requestAnimationFrame`…) are used outside `devices/`, `api/`, `storage/`, and `main.tsx` |
