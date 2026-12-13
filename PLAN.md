# AI Adventure — Plan and Research Notes

Starting point for building a classic-style text adventure as a Svelte PWA,
with room illustrations to be added later. Compiled 2026-12-12.

## Goal

A browser-playable, installable (PWA) parser adventure in the style of the
1970s mainframe cave games, with text input and an image slot per room.

## Implementation status (v0.1.0)

The classic game now has a TypeScript engine, generated JSON from the original
1977 database, and a Svelte PWA with offline play, command history, automatic
resume, checkpoints, portable saves, and a room-ID debug toggle. Tests cover
the original data, puzzle/actor rules, a complete 350-point puzzle replay,
and browser/offline behavior. See `DESIGN.md` for structures and test scope.

Honeylight illustrations cover rooms 1–11. The remaining rooms and the
future AI extension mode remain backlog work.
The sections below retain the original research and suggested architecture;
the earlier repository snapshot is historical, not the current build setup.

## Repo status (as of this commit)

- Repo: https://github.com/mckoss/ai-adventure (public, default branch `main`).
- Live site: https://mckoss.com/ai-adventure/ (mckoss.github.io/ai-adventure
  redirects there because the user site has the `mckoss.com` custom domain).
- `site/index.html` — hello-world placeholder.
- `.github/workflows/pages.yml` — deploys the `site/` folder to GitHub Pages
  on every push to `main` (Pages source = GitHub Actions).
- `.github/workflows/ci.yml` — job `check`; currently just asserts
  `site/index.html` exists. Replace with real build/test steps.
- Merge settings: squash only; "always suggest updating PR branches" on;
  head branches auto-deleted; squash commit uses PR title + body.
- Ruleset `main`: PR required (squash only), required status check `check`
  with "require branches to be up to date", no force-push, no deletion.
  Repository admins may bypass (so direct pushes to `main` still work).
- GitHub cannot force "rebase before squash" or make "Update with rebase"
  the default button; merge queue is unavailable for user-owned repos.

**When the Svelte app lands:** change `pages.yml` to build first
(`npm ci && npm run build`) and upload the build output (e.g. `build/` or
`dist/`) instead of `site/`, and make `ci.yml` run the build and tests so
the `check` status stays meaningful. Keep the job name `check` or update the
ruleset to match.

## Historical background

| Version | Date | Notes |
|---|---|---|
| Crowther original | ~1975–76 | Will Crowther, FORTRAN on PDP-10. Cave exploration, no scoring. Thought lost; recovered from Don Woods' Stanford backups and published/analyzed by Dennis Jerz (Digital Humanities Quarterly, 2007). |
| Crowther & Woods "350-point" | 1977 | Don Woods' expansion at Stanford (PDP-10 / DEC-10). The version that spread across DEC sites in 1977–78 — most likely the one played in 1978. Code + `advent.dat` data file. |
| Crowther & Woods 2.5 "430-point" | 1995 | Last revision by the original authors. Same core cave plus additional scoring and content. |
| Open Adventure | 2017– | Eric S. Raymond & Jason Ninneman's C forward-port of 2.5, released with Woods' permission. Data in readable YAML (`adventure.yaml`), `-o` "oldstyle" flag, readline, reworked save format, bug fixes, large regression test suite. |
| bsd-games `adventure` | 1970s–80s port | Jim Gillogly's C port of the 350-point version, long distributed under a BSD license in `bsd-games`. |

Install Open Adventure to play/reference the classic: `brew install open-adventure`, run `advent`.

## Licensing findings

- No explicit public-domain declaration by Crowther or Woods for the original
  FORTRAN or `advent.dat` was found. Some ports describe the license as
  "unknown… likely public domain"; a University of Illinois archive page says
  Adventure "is now in the public domain" (basis not stated).
- Before 2017 the only notice in the 2.5 code was a rights reservation by
  Woods in the Makefile.
- On 15 May 2017 Woods gave Raymond written permission to release 2.5 under a
  BSD license → Open Adventure. Sources disagree on the exact variant
  (BSD-2 vs. BSD-3-Clause-Attribution; README has a CC-BY-4.0 SPDX tag) —
  the project's own `COPYING` file is authoritative.
- Gillogly's 350-point C port is BSD-licensed as part of bsd-games (covers
  his port; not a statement about Woods' original data file).
- Bottom line: Open Adventure and the bsd-games port have clear licenses; the
  original 1977 data file rests on long-standing informal tolerance. Do your
  own check before publishing anything derived from it.

### Sources

- Jerz — Colossal Cave Adventure source code: https://jerz.setonhill.edu/intfic/colossal-cave-adventure-source-code/
- IDEALS (University of Illinois): https://www.ideals.illinois.edu/items/16446
- ESR — "The Adventure begins again": https://esr.ibiblio.org/?p=7540
- Opensource.com — Revisit Colossal Cave with Open Adventure: https://opensource.com/article/17/6/revisit-colossal-cave-adventure-open-adventure
- A brief history of Colossal Cave Adventure: https://www.mipmip.org/advfamily/Advent/raym0430/advent-1.2/history.adoc
- IFWiki — Open Adventure: https://www.ifwiki.org/Open_Adventure_(RAYM0430)
- IFWiki — Advent: https://ifwiki.org/Advent
- LibreGameWiki — Adventure: https://LibreGameWiki.org/Adventure
- Interactive Fiction Archive (350-point source and ports): https://ifarchive.org/
- Example ports: https://github.com/troglobit/advent4, https://github.com/tikoci/adventure

## Suggested architecture (Svelte PWA)

### Stack

- **SvelteKit** with `@sveltejs/adapter-static` (full prerender / SPA
  fallback), or plain **Vite + Svelte** — either outputs static files for
  Pages.
- Pages serves under `/ai-adventure/`: set `paths.base` (SvelteKit) or
  `base` (Vite) to `/ai-adventure`, and use relative/base-aware asset URLs.
- **PWA:** `@vite-pwa/sveltekit` (or `vite-plugin-pwa`) for the manifest and
  a Workbox service worker; precache the app shell and world data so the
  game is fully playable offline. Lazy-cache room images.
- **TypeScript** for the engine; **Vitest** for unit tests; optionally
  Playwright for an end-to-end "walkthrough" test.
- Version: `package.json` is the source of truth; show `vX.Y.Z` in the UI
  (import from package.json via Vite `define`).

### Separation of concerns

```
src/lib/engine/      pure TS, no Svelte — fully unit-testable
  parser.ts          tokenize → normalize (abbrev, synonyms) → {verb, noun}
  world.ts           load/validate world data, lookup tables
  state.ts           game state: location, inventory, flags, turns, score, rng seed
  actions.ts         verb handlers (go, take, drop, look, inventory, …)
  rules.ts           conditional events, timers (lamp), wandering actors
  save.ts            serialize/deserialize state (versioned)
src/lib/data/        world data (JSON), loaded at startup
src/lib/components/  Terminal (scrollback + input), RoomImage, StatusBar
src/routes/          single page
```

Engine API idea: `step(state, inputLine) → { state, output: string[] }` — a
pure function. Makes save/undo trivial, enables deterministic replay tests
(seeded RNG), and keeps the UI dumb.

### Classic parser conventions

- One- or two-word commands: `VERB [NOUN]`, motion words alone (`N`, `IN`,
  `UP`, `XYZZY`-style magic words).
- Words matched on the first 5 characters (original behavior) — makes
  abbreviations work naturally.
- Vocabulary tables: motion words, objects, action verbs, special words,
  each with synonyms mapping to one id.
- Default responses for unknown words / impossible actions; "I don't know
  that word." style feedback.
- Commands: LOOK, INVENTORY, TAKE/DROP, SCORE, SAVE/RESTORE, QUIT, BRIEF/VERBOSE.

### World data model (suggested JSON shape)

```jsonc
{
  "rooms": {
    "R1": {
      "short": "…", "long": "…",
      "image": "rooms/R1.webp",           // optional, for illustrations
      "flags": ["lit"],
      "exits": [
        { "words": ["n", "north"], "to": "R2" },
        { "words": ["down"], "to": "R5", "if": { "carrying": "rope" },
          "else": "msg.too_steep" },
        { "words": ["e"], "to": "R9", "chance": 50 }   // random/maze exits
      ]
    }
  },
  "objects": { "lamp": { "names": ["lamp", "lante"], "start": "R3",
                          "states": ["off", "on"], "treasure": false } },
  "messages": { "too_steep": "…" },
  "rules": [ /* timers, events, actor behavior */ ]
}
```

- Keep exits as an ordered list of conditional rules (like the original's
  travel table) — first match wins. Covers locked doors, carried-item
  checks, probability, and forced moves.
- Store image refs on rooms now so illustrations drop in later.
- Validate data at load (every exit target exists, every object start room
  exists) and in a unit test.

### Mechanics checklist

- Light/darkness: dark rooms, lamp on/off, lamp battery countdown, falling
  into pits in the dark.
- Inventory capacity limit.
- Treasures + score; deposit location; max score; rank titles.
- Maze rooms sharing identical descriptions; drop-items-to-map trick.
- Wandering actors with per-turn probability (thief, hostile creatures).
- Magic words / teleport.
- Hints (cost points), turn counter, end game / closing.
- Death + reincarnation offers.
- Save/restore to `localStorage` (or IndexedDB) with a versioned schema;
  multiple slots; export/import as a file.

### UI

- Monospace terminal-style scrollback, input pinned to bottom, autofocus,
  command history (↑/↓), mobile-friendly (16px input to avoid iOS zoom,
  `enterkeyhint="send"`).
- Room image panel above/beside text; hide when absent; preload adjacent
  rooms' images.
- Optional retro theme (green/amber on black) + light/dark modes.
- Show semver in the header.

### Illustrations (later)

- One image per room keyed by room id, e.g. `static/rooms/<id>.webp`,
  ~1024×640, compressed WebP/AVIF.
- Generate from each room's long description with a consistent style prompt
  (same palette, medium, aspect ratio) for visual coherence.
- Runtime-cache via the service worker so visited rooms work offline.

### Testing

- Parser unit tests (abbreviations, synonyms, unknown words).
- Data validation test.
- Scripted walkthrough tests: feed a command list into `step()` with a fixed
  seed and assert key outputs/score — guards against regressions as the
  world grows.
- CI: `npm ci && npm run check && npm test && npm run build` in the `check`
  job.

## Future backlog: AI extension mode (not yet designed)

Add an optional AI mode that can extend the game's vocabulary and morph the
world itself, including inventory items and the map. The behavior, scope,
and architecture of this mode remain to be designed. This is a future goal,
not part of the initial faithful recreation of the classic game.

## Suggested next steps

1. `npm create svelte@latest` (or `npx sv create`) in the repo root, static
   adapter, TypeScript, Vitest.
2. Set the base path to `/ai-adventure`; update `pages.yml` to build and
   upload the build dir; update `ci.yml` to build + test; delete `site/`.
3. Implement the pure engine + parser with a tiny 3–4 room test world.
4. Terminal UI component wired to `step()`; save/restore.
5. Add the PWA plugin; verify install + offline on phone.
6. Author/import the full world data; add walkthrough tests.
7. Add room images.
