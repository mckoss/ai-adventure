# Classic Adventure (Colossal Cave - 1977)

Play the classic 1977 Crowther/Woods **Colossal Cave Adventure** in a browser:
[Start exploring](https://mckoss.com/ai-adventure/).

A TypeScript engine interprets the original 350-point game's database and
recreates its puzzles, inventory, travel rules, creatures, scoring, and ending.
The Svelte PWA works on desktop and mobile and can run offline.

## Playing

Adventure understands short commands, usually one or two words. The
opening instructions are shown automatically; then explore:

```text
EAST
TAKE LAMP
TAKE KEYS
INVENTORY
WEST
```

Tap the retro compass rose to send a movement command without opening the
mobile keyboard. On phones, it sits beside the command input in a compact
panel; tap its center + to expand the targets. Direction taps clear the command
box and briefly display the equivalent text command. Every new adventure
automatically accepts the opening instructions and is ready for movement. Recognized bearings light up; unavailable bearings are dimmed.
Up and Down arrows appear where the room recognizes those commands. Locks and
other puzzle obstacles still apply. Movement pauses while answering a question.

Use `NORTH`, `SOUTH`, `UP`, `DOWN`, and other directions; abbreviations such as
`N` and `SW` work. Try `LOOK`, `HELP`, `SCORE`, `TAKE`, `DROP`, `OPEN`, and
`READ`. The classic vocabulary matches the first five letters of a word.
Tap an object in the room illustration (or enlarged view) to issue its TAKE
command. Normal puzzle and carrying rules apply; distant objects cannot be
taken from another room. The inventory icon strip shows carried items and
updates with their state.

The game sometimes asks a follow-up question; answer it before continuing.
The field guide gives basic controls without revealing puzzle solutions.

Press Enter to submit a command. The up and down arrow keys recall previous
commands. Enable **Debug mode** to show the current room ID while navigating;
this preference stays on the device. Use **New adventure** to begin again; confirmation is required.

## Saves and offline play

- Progress resumes automatically in the same browser on the same device.
- **Save checkpoint** keeps a separate snapshot. **Restore** returns to it.
  Starting a new adventure replaces automatic progress but keeps the checkpoint.
- **Export save** downloads a JSON file. **Import save** restores one, including
  inventory, puzzle state, randomness, pending questions, and recent transcript.
- Saves stay on your device; there is no account or cloud synchronization.
  Clearing browser storage removes automatic progress and the checkpoint.
  Export a file if you want a lasting backup.

Load the game online once and allow its service worker to activate. It can
then reload and play offline. Install it using the browser's app installation
menu or **Add to Home Screen**; an **Install app** button appears when the
browser supports that prompt. Installation is optional for browser play.

## Development

Use Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, including `/ai-adventure/`.
The app version is read from `package.json` and shown in the header.

Before publishing:

```sh
npm run data:check
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests use the compiled app through Vite preview. For a manual preview,
run `npm run preview` after building. CI checks data generation, TypeScript,
engine tests, the production build, and browser behavior. GitHub Pages deploys
`dist/` when `main` changes.

Use `npm run test:coverage` for a detailed engine/parser coverage report.

`src/game-data.json` is generated from the original `advent.dat`. After an
intentional parser or data change, use `npm run data:import` and review the
generated changes; do not edit the JSON by hand.

## Design and history

- [Engine API, data model, save format, and test scope](DESIGN.md)
- [Project plan and future backlog](PLAN.md)
- [Original sources, checksums, provenance, and rights notes](original/README.md)
- [Classic 1977 game database](original/1977-crowther-woods/advent.dat)

This release is the classic game. A future AI mode may expand the vocabulary
and morph inventory items and the map; that mode is still to be designed.

The historical sources remain intact. Their archives contain no explicit reuse
license; this project does not assert public-domain status or assign them a
new license. See the provenance notes and licensing research in the plan.

## Local art review

Run `npm run dev` and open `review.html#15` beside the game under
`/ai-adventure/` on the local Vite server. Left and right arrow keys,
Previous and Next, the number field and the thumbnails select rooms.
Use **Find a room by title** to see title matches, then press Enter or **Go**
to jump to the first match. Choose a suggested full title to jump to that room.
Travel buttons follow possible destinations regardless of puzzle conditions.
Toggle objects or choose a scene state to inspect alternate views. Click the
large image to zoom. The review uses a temporary game state and never loads
or writes player saves. Only the game entry is included in the Pages build.

### Reviewing earlier artwork

In a full Git checkout, open the local review page and use **Render** to
select a previous background. **Compare** keeps the current illustration on
the left and the selected earlier one on the right. Use the navigation buttons
to continue comparing rooms. Mobile stacks the images. Each label uses the
release in which the image changed and a short Git image hash. **Current only**
means this checkout has no older render for that scene state.

The archive includes committed room images. Keep a desired iteration in a
commit on main before replacing it. A squash merge retains the final version
of a branch. Uncommitted drafts and individual intermediate commits from a
squashed branch do not appear. Use a full clone to review the complete history.

### Queuing artwork feedback

In the local review app, use **Image rework** to request a regeneration or
revert. Choose the current image or an earlier render as the source, add
instructions, and click **Save request**. **Use render I’m viewing** selects
the render shown by the history control. **Backlog** lists saved requests;
revisit a room to update or remove its request. Save before closing the page.

Requests are plain JSON files in `art-backlog/`, with exact source images in
`art-backlog/sources/`. They are available to your coding agent directly and
can be committed to carry them between machines. Nothing is regenerated or
reverted until you ask the agent to process the backlog. Requests target
backgrounds; scene states sharing a background also share its request.

### Object image reviews

The room review lists the overlays for its selected state, including distant
objects visible through openings. Each link opens `object-review.html` in a
separate tab, preserving the room prompt. Object pages preview transparency,
allow selection of earlier renders, and queue regeneration or reversion.
The overlay asset is shared: changing it affects every room using that image.

Object requests live in `art-backlog/objects/<asset>.json`, with exact source
bytes in `art-backlog/objects/sources/<hash>.webp`. `kind: "object"` and `object`
identify the catalog object; `scene` names the actual overlay file (including
variants such as `lit` or `vine`). `room` and `state` retain review context.
Room background requests stay in `art-backlog/<scene>.json`. Both queues are
local Vite features; saved requests wait until image work is requested.
Use `npm run test:review` for the local review browser checks.

Inventory icons are interactive: tap food to eat, water to drink, or the lamp to toggle it. Other items open an action chooser; opening or canceling the chooser does not spend a turn. Typed commands remain available for every item. The app icon is a transparent cutout of the well house in room 1.

Use the folded-paper **Map** button beneath the compass to see explored rooms and a pulsing current-room marker. Drag to pan, pinch or use +/− to zoom, **Fit map** to frame the explored area, and **Your location** to return to your room. The sepia paper map uses uniform circular nodes with one-word labels sized to fit; tap one for its full name and known routes. Enable the game's **Debug mode** before opening Map to see all 140 rooms and room IDs.

Map routes prefer compass directions to synonyms and omit compass-letter labels. They leave the actual command ports. Reciprocal travel shares one connector attached to the command port at each end; two arrows appear only when both directions are known. One-way arrivals use the opposite bearing. Up/Down and other commands use separate ports. Short dashed exits stop before revealing unvisited rooms. Routes show possible travel, including conditional puzzle outcomes; crossings are not junctions. Exploration is included in autosaves, checkpoints, and exported saves. Older saves recover visited rooms, but their unrecorded travel must be explored again. Reduced-motion settings replace the location pulse with a steady highlight.


Selecting a room highlights only its outgoing exits. Each command has a colored
port and its own route track. Tap a port, route, or arrow in the exit selector to
isolate that command; its name and possible outcomes appear below the map. Tap an
outcome to trace that destination, or **All exits** to restore the overview.
Conditional exits use dotted routes; unconditional routes stay solid.
Conditional returns (such as the snake blocking King’s north exit) are listed
without drawing misleading connections through other destinations. Equivalent
synonyms share one command; commands with different conditions remain separate.
Normal mode keeps untraveled outcomes anonymous.

The layout is precomputed in `src/map-layout.json`, loaded when the map opens.
Run `npm run map:route` to regenerate connections while retaining room placement.
The router pairs reciprocal commands, reserves the most constrained port pairs
first, and allocates exclusive horizontal/vertical tracks on six-unit channels.
It tries a monotone staircase between port leads first. Required return loops
preserve the command ports, with strong penalties for direction reversals and
extra bends. Reciprocal paths share exactly the same geometry; unrelated routes
can cross but cannot share channel segments. Port leads stay straight, including
45-degree leads for diagonal commands. No fractional offsets are added afterward.

When channels cannot fit, the generator widens room spacing in small increments.
The report records actual lengths, bends, crossings, channel spacing, and the
number of monotone versus return connectors. Historical placement metrics live
separately under `report.placement`; `report.routing` describes the current lines.

`npm run map:optimize` additionally runs seeded simulated annealing with room
moves and swaps, holding surface rooms 1–8 fixed during the search. Its objective
uses squared routed lengths plus penalties for wrong-side placement (×2),
crossings (×400), and bends (×144). `MAP_STEPS` changes its search budget. This is
a heuristic optimization, not a guarantee of a global minimum.
