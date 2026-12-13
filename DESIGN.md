# Adventure engine and data design

The initial game recreates the 1977 Crowther/Woods 350-point Adventure.
The TypeScript engine uses the original numeric identities and ordered rules
so behavior can be traced to `original/1977-crowther-woods/advent.for`.
The historical files remain unchanged. The future AI extension mode in
`PLAN.md` has not been designed; this document describes the classic mode.

## Source and generated JSON

`original/1977-crowther-woods/advent.dat` is the canonical historical database.
`src/parse-data.ts` reads its twelve numbered sections and produces the
`AdventureData` structure. `src/game-data.json` is the checked-in, generated
runtime database, loaded by `src/data.ts`. The browser does not parse FORTRAN
or download the historical source directory.

Run `npm run data:import` after an intentional database/parser change.
`npm run data:check` verifies that the JSON matches the source; CI runs it.
Do not hand-edit the generated JSON. Historical text retains its capitalization
and line breaks; tabs embedded in prose become spaces, and CRLF is normalized
to LF. Source annotations after vocabulary words are not vocabulary.

All keyed JSON objects use decimal strings as keys; TypeScript interfaces use
`Record<number, ...>` for numeric lookup. Ordered arrays must retain order.
Numeric IDs are identities, not array offsets to be reassigned.

| JSON property | Original section | Shape and meaning |
| --- | --- | --- |
| `long` | 1 | Room ID → multiline long description. All 140 locations, including forced-motion locations. |
| `short` | 2 | Room ID → short description; some rooms have no short description. |
| `travel` | 3 | Origin room ID → ordered array of `TravelRule` records. |
| `vocabulary` | 4 | Uppercase word of at most five characters → array of encoded meanings, in source order. |
| `objects` | 5 | Object ID → `{ inventory, states }`; `states` maps property value to multiline description. |
| `messages` | 6 | Message ID → multiline text. IDs have no implicit ordering meaning. |
| `placements` | 7 | Object ID → `{ place, fixed }`, giving initial locations and mobility. |
| `actionDefaults` | 8 | Action ID → default message ID. Zero means no message. |
| `conditions` | 9 | Room ID → bit mask for light, liquids, actor restrictions, and hints; forced rooms override to 2. |
| `classes` | 10 | Ordered `{ score, text }` array; `score` is the inclusive upper bound for that rank. |
| `hints` | 11 | Hint ID → `{ turns, cost, question, message }`. Question and answer are message IDs. |
| `magicMessages` | 12 | Historical administration/startup message ID → text, preserved even where timesharing administration does not apply. |

A shortened example (not a separate database):

```json
{
  "long": { "1": "YOU ARE STANDING AT THE END OF A ROAD..." },
  "travel": {
    "11": [
      { "encoded": 303008, "destination": 8, "condition": 303, "motions": [63] },
      { "encoded": 9, "destination": 9, "condition": 0, "motions": [64] }
    ]
  },
  "vocabulary": { "NORTH": [45], "KEYS": [1001], "ROD": [1005, 1006] },
  "objects": { "3": { "inventory": "*GRATE", "states": { "0": "THE GRATE IS LOCKED.", "1": "THE GRATE IS OPEN." } } },
  "placements": { "3": { "place": 8, "fixed": 9 } }
}
```

### Travel rules

`TravelRule` contains `encoded`, its decoded `destination` and `condition`,
and `motions`, an array of motion IDs. `encoded = condition * 1000 + destination`.
Keep both the original encoding and decoded fields for auditability.

Start at the first row matching the command's motion (or forced motion 1).
On condition failure, skip rows with the same encoded destination and try the
next different destination, even if that row lists different motion words.
This fallthrough behavior is essential: independently filtering every row
by the original motion changes the map and puzzle rules.

| Condition | Meaning |
| --- | --- |
| 0 | Unconditional. |
| 1–99 | Success with this percentage probability. |
| 100 | Unconditional for the player; prohibited to dwarves. |
| 101–200 | Carry object `condition % 100`. |
| 201–300 | Carry the object or be at either side of its placement. |
| Above 300 | Object property must differ from `floor(condition / 100) - 3`. |

| Destination | Meaning |
| --- | --- |
| 0 | Death. |
| 1–300 | Room ID, possibly a forced transition. |
| 301 | Narrow plover/alcove passage; only the emerald can be carried. |
| 302 | Drop the emerald before continuing the plover transport fallback. |
| 303 | Troll bridge logic, including payment, return crossing, and bear collapse. |
| Above 500 | Print message `destination - 500` and remain in place. |

A forced room has motion 1 in its first travel row and immediately resolves
its next transition without another command. These locations still carry
text and conditional rules and must not be collapsed out of the database.

### Vocabulary, objects, and room bits

Vocabulary matches the first five characters, case-insensitively. For a
meaning `n`, `floor(n / 1000)` gives its class: 0 motion, 1 object, 2 action,
3 direct message. `n % 1000` gives the class's ID. Multiple meanings are
preserved, including the two rods. Parser context and object presence resolve
which meaning applies.

Object `inventory` is the name used in inventory; `states[property]` is the
room description for that state. `>$<` is the original suppression marker,
not player-visible prose. The engine handles this marker. Properties have
object-specific meanings: for example, bottle 0 is water, 1 empty, 2 oil. The plant is object 24,
its upper-room representation is 25, and the mirror is 23.
Treasures 50–64 begin with property −1 (unseen). Discovery sets them to 0,
except rug and chain, which begin discovered at property 1. The closed-cave
repository also uses negative properties to hide objects in piles; do not
interpret every negative property as an undiscovered treasure.

Object locations use 0 for absent/destroyed and −1 for carried. A positive
`place` is its room. `fixed = 0` means movable, −1 immovable, and a positive
`fixed` places an immovable object's second side in another room. Thus the
grate can be operated from both rooms 8 and 9. Liquids follow the bottle's
contents and are not independent inventory slots.

Room condition bits are: 0 light; 1 oil (when bit 2 is set); 2 a liquid
source; 3 pirate-restricted region; 4–9 hint regions. A forced room's mask is
2, overriding these bits. The engine checks forced motion before darkness.

## Engine API

`src/engine.ts` has no DOM, storage, network, or Svelte dependency.

```ts
createGame(seed?: number): GameState
step(state: GameState, input: string): { state: GameState; output: string[] }
describe(state: GameState, long?: boolean): string[]
score(state: GameState, final?: boolean): number
isGameState(value: unknown): value is GameState
```

`createGame` initializes the original placements and asks whether instructions
are wanted. `step` returns the next serializable state and ordered paragraphs
of output. The UI renders paragraphs as plain text. Questions such as death,
quit, hints, and attacking the dragon persist across calls through `pending`.
`describe` renders without advancing time or discovering treasures; discovery
is an engine entry effect. `score` reports the current score, with final-only
bonuses when requested.

Randomness is a seeded 32-bit generator stored in `rng`, so replaying the same
commands from the same saved state produces the same results. This is a
modern deterministic generator, not an emulation of PDP-10 clock-dependent
randomness. Original probability thresholds are retained. Browser saving
replaces the original timesharing suspend/resume and cave-hours restrictions.

## Game state

`GameState` has `schemaVersion: 1`. Numeric indexed arrays retain unused slots
so original IDs can be used directly. The data is shared and immutable by
convention; a state holds only the changing part of the world.

| Fields | Meaning |
| --- | --- |
| `location`, `oldLocation`, `oldLocation2` | Current room and travel history for BACK and death inventory recovery. |
| `turns` | Count of commands; yes/no replies do not consume ordinary turns. |
| `place`, `fixed`, `prop` | Arrays of length 101, indexed by original object ID. Current placement, mobility/second side, and puzzle state. |
| `visits` | Array of length 151; room visits control short versus long descriptions. |
| `dwarfLocations`, `dwarfPrevious`, `dwarfSeen` | Six actor slots: first five dwarves, last the pirate. |
| `dwarfStage`, `dwarfKills`, `knifeLocation` | Encounter activation, combat, and transient knives. |
| `lampLife`, `lampWarned` | Battery countdown and warning state. |
| `deaths`, `gaveUp`, `ended` | Reincarnations, quitting, and terminal status. |
| `closing`, `closed`, `panic`, `clock1`, `clock2` | Treasure-triggered closing countdown and repository endgame. |
| `tally`, `lostTreasures` | Undiscovered and irretrievably lost treasure counts. |
| `bonus` | Original ending message identity, used to distinguish endgame outcomes. |
| `hinted`, `hintTurns` | Arrays of length 20; accepted hints and region dwell counters. |
| `brief`, `detail`, `westCount` | Description preferences and original command-response counters. |
| `foobar` | Ordered FEE/FIE/FOE/FOO incantation progress. |
| `rng`, `wasDark` | Reproducible random state and previous-turn darkness. |
| `pending` | Optional discriminated question: instructions, quit, death, dragon, oyster, hint-offer, or hint-cost. Hint questions include `hint`. |
| `pendingVerb`, `pendingObject` | Optional parser continuation for commands completed in a later input. |

Treasures score for discovery and intact deposit in room 3. Additional points
cover cave exploration, survival, cave closing, repository outcome, and the
magazine at Witt's End; accepted hints deduct points. The maximum is 350.

## PWA and saves

Vite builds the Svelte UI for `/ai-adventure/`. The generated service worker
precaches the page, scripts, CSS, icons, manifest, and bundled game data.
After one successful online load and service-worker activation, the whole
game can run offline. No AI or external service is needed for classic mode.

The UI stores JSON envelopes shaped as:

```ts
{
  format: 'ai-adventure';
  version: 1;
  state: GameState;
  entries: { kind: 'story' | 'command' | 'notice'; text: string }[];
}
```

`ai-adventure-session-v1` is the automatic resume slot;
`ai-adventure-save-v1` is the explicit checkpoint. Export/import uses the same
format so a game can move between devices. Only the most recent 500 transcript
entries are stored; world state remains complete. Import validates schema,
array dimensions, field types, and room/object references before replacing the
current game. Saves preserve RNG and pending questions. Debug mode is a separate, device-local preference (`ai-adventure-debug`);
it reveals the current room ID without changing engine behavior.
The save version is
independent of the app's semver, which comes only from `package.json`.

## Correctness checks

- Data tests verify counts, multiline text, vocabulary ambiguity, object
  states, section integrity, and cross-references.
- Engine regression tests cover command parsing, conditional travel, inventory,
  puzzle state changes, hazards, encounters, death, scoring, and closing.
- A complete treasure/puzzle replay reaches the 350-point ending. Its initial
  fixture parks stochastic actors and places the chest at the pirate's lair;
  actor behavior is tested independently, rather than claimed as part of that
  replay.
- Deterministic exploratory command streams check state validity and save/replay
  parity beyond the scripted solution.
- Browser tests exercise real text play, saves, file import/export, keyboard
  history, mobile layout, and service-worker-controlled offline reload.

Run `npm run data:check`, `npm run check`, `npm test`, `npm run build`, then
`npm run test:e2e`. These tests establish concrete regression coverage, not
proof that every possible command sequence is identical to the original.

`npm run test:coverage` produces the optional engine/parser coverage report.

## Room illustrations

All 140 locations have original Honeylight scenes generated with Gemini Nano
Banana 3. The PWA precaches the backgrounds in `public/rooms/<id>.webp` and
transparent cutouts in `public/items/`. The scene follows the current location
and light level on movement, lamp changes and restore. Seven alternate backgrounds
show both sides of the open grate, the crystal span and the broken wooden
bridge, plus the opened iron door. Each uses the same object property as
the engine. The regular and enlarged views share this selection.

The 65 historic short descriptions omit locations and sometimes repeat.
`src/room-titles.ts` supplies a unique display title for every location,
retaining historic names where possible. These labels do not change
`advent.dat`, parser vocabulary or game logic. Normal play labels maze views
“Twisty Passages” or “Dead End”. Debug mode and the developer review
show their unique names and location numbers.

### Continuity across rooms

The Honeylight palette follows the player throughout the cave. Each region
has its own light, material and scale. Use a neighboring view as a reference
when generating a new scene and check it against the reverse approach.

- The orange column links the Bird Chamber to the maze overlook. The pit in
  14 opens into the dome of 15 and 22. A separate grand stair joins 15 and 19.
  Ivory ribs and mist continue across the fissure to 41.
- The cut rims and elevated opening in 23 and 67 locate the west pit in 25.
  Plant growth changes the overlay at each of these viewpoints.
- Contrast the repeated masonry of the alike maze with distinct mineral
  textures and passage shapes in the different maze.
- The paired windows in 35 and 110 look across the mirror canyon. Cold
  mist ties the reservoir to the chasm. Dark stone and reflected fire
  build toward the volcano, with a cooler path to the bear.
- The bronze disk identifies the same dragon court from both approaches.
  The mirror and floor pattern connect the two ends of the repository.

Explicit sightlines show the bird below the orange column and the bear
and chain beyond the doorway. Distant objects follow placement without
becoming reachable or affecting treasure discovery.

`RoomScene.svelte` uses the same layers at normal size and in the zoom view.
`room-items.ts` derives visible props from `place`, `fixed` and `prop`. Positions
are percentages from the top left to the object's bottom center. Special
placements reserve space for native objects. Other rooms share a foreground
layout. Extra drops move to smaller slots when a room fills up.

Cutouts use object IDs, with named alternatives for the lit lamp, empty or
oil-filled bottle, growing vine, broken vase, fallen dragon and spread rug.
Water and oil travel inside the bottle. The inventory shows the rolled rug.

`TurnResult.illustrations` maps output line indices to arrays of `{item, prop}`
or `{room}`. Inventory thumbnails capture each object's state at that turn.
Forced moves can pass through several locations before the next prompt, so
their illustrations accompany the travel text. A silent move shares the next
line. Saved transcript entries may include an optional `art` array of local
asset names. Earlier version 1 saves still load without thumbnails.

### Reviewing visual history

The development server reads the Git history of `public/rooms` only when the
review page requests its index. Each location and scene variant has a list of
distinct WebP blob hashes, newest first. The current working image is served
normally. An older image is read on demand using a hash from the index. No
archive is copied to `public`, the offline cache or the production build.
Historical views omit the movable layers because today's placement coordinates
belong to today's backgrounds. Refresh the reviewer after changing Git history.

Across the cave, the level of craft remains visible even where the structure
has failed. Broken capitals and worn inlays carry the hall's design into the
ruined galleries. Teal bands connect the waterworks, fossil reliefs line the
shell beds and scorched bronze trim survives along the volcanic road.
