---
name: implement-feature
description: Implement, review, test, and open a PR for a Lune Web feature. Use whenever building, adding, or changing a feature or UI in lune-web.
---

# Implement a feature (Lune Web)

Follow the steps in order. Do not skip verification or media checks.

## 1. Explore & branch

1. Branch from up-to-date `main` (`feat/…`, `fix/…`, `chore/…`), unless already on the feature branch.
2. Search for the feature's nouns and list in a few lines: **What exists / What is missing / What I will reuse**.

## 2. Load applicable rules

Read `AGENTS.md`, `web/AGENTS.md`, `web/ARCHITECTURE.md`, and `docs/design/motion.md` when animating. Note the rules at risk for step 4 (`src/architecture.test.ts`, `.oxlintrc.json` browser-global boundaries, theme tokens, reduced motion).

## 3. Build bottom up

1. Models (`web/src/models/`) and theme tokens (`web/src/theme/tokens.ts`)
2. Sources (`web/src/api/`, `web/src/storage/`) and devices (`web/src/devices/`)
3. Repositories (`web/src/repositories/`)
4. Services (`web/src/services/`): pure, stateless rules
5. Blocs (`web/src/blocs/`): state & orchestration (never import another bloc)
6. Screens (`web/src/screens/`) and type-2 components (`web/src/components/`)
7. Unit & bloc tests (`web/src/tests/`)

## 4. Review & verify

1. Review `git diff main` against step 2: strict layer boundaries, no browser globals outside `devices/`, `api/`, `storage/`, `main.tsx`, no real song lyrics or secrets.
2. Run the full verification suite:
   ```bash
   cd web && npm run lint && npm test && npm run build
   ```

## 5. Visual & motion proof

- Verify built `web/dist/` on desktop (`1280px`) and mobile (`390px`), plus Arabic RTL and error/empty states when touched, using invented songs only.
- Capture **screenshots** (before/after when changing existing UI) and a **GIF / MP4 recording** proving the flow or animation.
- Inspect every screenshot yourself before opening the PR.

## 6. Commit & open PR

1. Commit using Conventional Commits (max 72 chars) with the repo's GitHub noreply email, and push the branch.
2. Push media assets to an orphan `pr-assets/<short-name>` branch (never merged into `main`) and embed them with `https://github.com/<owner>/<repo>/blob/<commit>/<path>?raw=true`.
3. Open the PR using this exact structure. Write for **10-second skimming** without dropping technical facts: **no long sentences** (max ~15 words per line, no semicolon-packed paragraphs), structured `**Label:** short phrase` bullets, compact flow diagram, and a tight testing table:

```markdown
## What
One short sentence — what changed for the user.

## Why
One short sentence — the problem and chosen approach.

## How
- **API / Storage**
  - Short structured bullet (≤15 words)
- **Logic**
  - Short structured bullet (≤15 words)
- **UI**
  - Short structured bullet (≤15 words)

## Flow
(Mermaid `flowchart LR` matching the real code path; omit for trivial copy/style tweaks)

## Screens
(Screenshots — before/after when changing UI — plus GIF/MP4 proof. Invented songs only.)

## Testing
| Check | Result |
| --- | --- |
| `npm run lint` | passed (counts) |
| `npm test` | passed (counts) |
| `npm run build` | passed |
| Browser proof | short result |

**Not verified:** short list, or "none".
```
