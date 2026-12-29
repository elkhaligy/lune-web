---
name: plan-feature
description: Plan a Lune Web feature, screen, or UX flow before writing app code. Audit existing components for reuse, optionally rethink an existing flow with click counts, preview options before coding, and write a flow-first bottom-up plan with a skimmable file-changes table. Use when asked to plan, design, or rethink a screen or feature.
---

# Plan a feature (Lune Web)

Write no app code (`web/src/`) in this skill. Execute steps in order and stop at approval gates.

## 1. Reuse audit

Search before designing, and open matches to confirm they fit:
- `web/src/components/`, `web/src/screens/`, `web/src/theme/`
- `web/src/blocs/`, `web/src/services/`, `web/src/repositories/`
- `web/src/api/`, `web/src/storage/`, `web/src/devices/`, `web/src/models/`

Output a short table: **Need | Existing path | Reuse / Extend / New (with reason)**. Note any outside API or browser limitation upfront (e.g. Spotify endpoints, CORS, rate limits).

## 2. Rethink flow (when simplifying or redesigning an existing screen)

Skip this step for a brand-new flow with no current screen.

1. Read the current screen, overlays/dialogs, and backing blocs/repositories.
2. List the user's jobs (most frequent first), with today's steps and clicks.
3. For each step, ask in order: Can it go away? Can the app default/infer it? Can it merge into the current screen? Can the user start from the actionable item? What happens on error, empty state, or slow load?
4. Compare **Job | Clicks today | Clicks proposed**. If the new flow is not clearly better, say so and keep the current one.

## 3. Propose the design

1. Read `web/AGENTS.md`, `web/ARCHITECTURE.md`, and `docs/design/motion.md` when anything moves. Architecture, accessibility, browser-global rules, and `web/src/theme/tokens.ts` always win.
2. Render 1–2 visual options as a self-contained HTML mock (preview and inspect every image before presenting).
3. Cover stress cases too: mobile (`390px`) and desktop (`1280px`), colourful / light / B&W covers, long titles, Arabic RTL + LTR text, empty/rate-limit states, and `prefers-reduced-motion`. Use invented songs only.
4. Present the options with your recommendation and one line of rationale.

**Stop.** Wait for the user to approve or iterate on the design.

## 4. Write the implementation plan

Keep the plan **short and scannable without losing key details**—the **flow is the most important part**:

1. **Flow first**: show the end-to-end event/data flow across layers in a few crisp lines or a compact diagram (UI → bloc → service/repository/API/storage → state → UI, including error/edge branches).
2. **Guardrails**: brief bullets on rules at risk (`src/architecture.test.ts`, `.oxlintrc.json` browser globals, tokens, reduced motion), any intentional deviation, out-of-scope items, and open questions.
3. **Proposed file changes** *(always at the end, short and skimmable)*: a compact table listing every file to create or edit, ordered bottom-up across layers (`models/`, `sources/` (`api/`, `storage/`), `devices/`, `repositories/`, `services/`, `blocs/`, `screens/`, `components/`, `tests/`):

| Layer | File path | Action | Change (≤12 words) |
| --- | --- | --- | --- |

**Stop.** Wait for approval, then build with `implement-feature`.
