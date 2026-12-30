# Rules for Lune Web

Canonical rules for any AI agent working in `web/`. `CLAUDE.md` symlinks to this file.
Adapted from the `french-practice` architecture for the standalone web version of Lune.

1. **Search for packages first.** Before writing anything yourself, look for a maintained
   package that already does it. Write your own only when none fits, and say why.
2. **Strict layering.** Every file belongs to one layer, and a layer uses only the layers
   allowed below it. See [`ARCHITECTURE.md`](ARCHITECTURE.md). `src/architecture.test.ts`
   enforces this; fix the code, never loosen the test.
3. **Single responsibility.** Each layer, module and function has one job, with a clear input
   and output.
4. **Events in, state out.** Type 1 components use one or several blocs, type 2 only get props
   and call their parent, and type 3 are children with their own bloc. Blocs never call or
   listen to each other: they share data through a repository (`save…`, `watch…`), or else the
   type 1 component that uses both connects them. See [`ARCHITECTURE.md`](ARCHITECTURE.md).
5. **Readability first.** Directory names, file names and what is inside a file should be
   understood at a glance. Choose the clearer way over the shorter or cleverer one.
6. **Browser globals stay in the edges.** `window`, `document`, `location`, `localStorage`,
   `fetch`, `requestAnimationFrame`, etc. live only in `src/devices/`, `src/api/`,
   `src/storage/`, and `src/main.tsx`. `.oxlintrc.json` enforces this.
7. **Design and motion.** Tokens live only in `src/theme/tokens.ts`. Painted from the album
   cover, white and see-through white on top, glass capsules, one solid eclipse moon button.

## Motion principles

Follow `../docs/design/motion.md` plus these concrete web rules:

- **Nothing appears instantly.** Every screen/page (`lune-page-enter`), stage or view transition (`lune-stage-rise`), popover/dropdown (`lune-popover-in`), toast/notice (`lune-notice-in`), and error state (`lune-error-in`, keyed by message so repeated errors re-trigger) MUST enter with a deliberate GPU-composited animation. Never let a screen, dialog, menu, toast, or alert snap onto the screen un-animated.
- **Starts fast, settles softly.** Use spring or settle curves (`src/theme/tokens.ts`); no
  ease-in on arrival, no harsh bounce, and respect `prefers-reduced-motion` everywhere.
- **Alive and tactile.** Keep the choreographed boot curtain (`LunarBootLoader` expo upward wipe), spinning cursor-lit 3D moon (`LunarHorizon`), levitating word chips (`FloatingWordChips`), and magnetic primary buttons (`Magnetic`).
- **Nothing jumps or hitches.** Lock dialog and card heights, use invisible layout-matching
  placeholders while loading (never grey pulsing skeletons), and smoothly fade arriving data
  and decoded cover images.
- **Origin and direction explain the change.** Overlays pour out of and retract into the exact
  button pressed while the background blurs and dims; drilling into a view slides forward,
  going back slides left, and list items cascade with a short capped stagger.
- **Keep the reader's focus sharp.** Animate on GPU-composited `transform`/`opacity` layers,
  keep the active lyric line crisp (apply subtle velocity motion blur only to surrounding
  lines), isolate word glow to the active visual row, and verify physics with mid-motion tests.
- **Echo the playing song.** Floating panels inherit the current track's cover palette gradient
  over translucent night glass.

## Verification (every change)

```bash
cd web
npm run lint
npm test
npm run build
```
