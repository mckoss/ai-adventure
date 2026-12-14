<script lang="ts">
  import { roomTitle } from './room-titles';
  import { explore, restoreExploration, type Exploration } from './cave-graph';
  import Compass from "./Compass.svelte";
  import RoomScene from "./RoomScene.svelte";
  import { onMount, onDestroy, tick } from 'svelte';
  import { createGame, dark, describe, step, score, isGameState, type GameState } from './engine';

  import { gameData } from './data';
  import { inventoryItems, takeCommand, inventoryAction, inventoryChoices } from './object-controls';
  import { itemAsset } from './room-items';

  const version = __APP_VERSION__;
  const saveKey = 'ai-adventure-save-v1';
  const sessionKey = 'ai-adventure-session-v1';
  const debugKey = 'ai-adventure-debug';
  type Entry = { kind: 'story' | 'command' | 'notice'; text: string; art?: string[] };
  type Save = { format: 'ai-adventure'; version: 1; state: GameState; entries: Entry[]; exploration?: Exploration };
  const newGame = () => step(createGame(crypto.getRandomValues(new Uint32Array(1))[0]), 'YES');
  const opening = newGame();
  let game = opening.state;
  let exploration = restoreExploration(undefined, game);
  let showMap = false;
  let MapComponent: typeof import('./CaveMap.svelte').default;
  async function openMap() {
    try { MapComponent ??= (await import('./CaveMap.svelte')).default; showMap = true; }
    catch { notice = 'The map could not load. Please try again.'; }
  }
  const scenes: Record<number, string> = {
    1: 'A brick springhouse at the end of a sunlit forest road',
    2: 'A wooded hill with a road descending toward the distant springhouse',
    3: 'Sunlight falling across the spring inside the well house',
    4: 'A clear stream cascading over rocks in a wooded valley',
    5: 'Open woodland on the rim of a deep valley',
    6: 'A bend in the dirt road among trees near the valley',
    7: 'The stream disappearing into a narrow slit in limestone',
    8: 'A steel grate set into the floor of a dry depression',
    9: 'Sunlight filtering through the grate into a small limestone chamber',
    10: 'A low crawl over cobbles with dim light in the distance',
    11: 'Driftwood and debris beneath a steep underground canyon',
  };
  $: roomDark = dark(game);
  $: scene = scenes[game.location] ?? gameData.long[game.location]?.replace(/\n/g, ' ');
  let entries: Entry[] = opening.output.map(text => ({ kind: 'story', text }));
  $: carried = inventoryItems(game);
  let selectedItem: number | undefined;
  let directionEcho = '';
  let echoTimer: ReturnType<typeof setTimeout>;
  onDestroy(() => clearTimeout(echoTimer));
  let command = '';
  let history: string[] = [];
  let historyIndex = 0;
  let draft = '';
  let input: HTMLInputElement;
  let transcript: HTMLDivElement;
  let fileInput: HTMLInputElement;
  let notice = '';
  let showHelp = false;
  let debugMode = false;
  let showRestart = false;
  let online = true;
  let hasSave = false;
  let autosaveAvailable = true;
  let installPrompt: (Event & { prompt: () => Promise<void> }) | undefined;

  function snapshot(): Save {
    return { format: 'ai-adventure', version: 1, state: game, exploration, entries: entries.slice(-500) };
  }

  function persist() {
    try { localStorage.setItem(sessionKey, JSON.stringify(snapshot())); autosaveAvailable = true; }
    catch { autosaveAvailable = false; notice = 'Automatic save unavailable. Export a save to keep your progress.'; }
  }

  function restoreValue(text: string) {
    const value = JSON.parse(text) as Partial<Save>;
    if (value.format !== 'ai-adventure' || value.version !== 1 || !Array.isArray(value.entries)) {
      throw new Error('This is not a supported Adventure save.');
    }
    if (!isGameState(value.state)) throw new Error('Invalid game state.');
    const restored = value.state;
    const restoredEntries: Entry[] = value.entries.slice(-500).filter(entry =>
      entry && ['story', 'command', 'notice'].includes(entry.kind) && typeof entry.text === 'string' &&
      (entry.art === undefined || (Array.isArray(entry.art) && entry.art.length <= 3 &&
        entry.art.every(path => typeof path === 'string' && /^(rooms\/[0-9]{1,3}|items\/([0-9]{1,2}|lit|empty|oil|shards|vine|fallen))$/.test(path))))
    );
    exploration = restoreExploration(value.exploration, restored);
    game = restored;
    entries = restoredEntries.length ? restoredEntries : describe(game).map(text => ({ kind: 'story', text }));
    command = '';
    persist();
    scrollToEnd();
  }

  async function scrollToEnd() {
    await tick();
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }

  function submit() { directionEcho = ''; runCommand(command.trim(), true); }

  function move(command: string) {
    if (game.pending?.kind === 'instructions') runCommand('YES', false);
    if (game.pending || game.ended) return;
    const text = ({ N:'NORTH', S:'SOUTH', E:'EAST', W:'WEST' } as Record<string,string>)[command] ?? command;
    runCommand(text, false);
    directionEcho = text;
    clearTimeout(echoTimer);
    echoTimer = setTimeout(() => directionEcho = '', 1400);
  }

  function takeObject(id: number) {
    if (game.pending || game.ended || dark(game)) return;
    const text = takeCommand(id);
    if (text) { command = ''; runCommand(text, false); }
  }

  function showItemDialog(node: HTMLDialogElement) { node.showModal(); }

  function useInventory(id: number) {
    if (game.pending || game.ended || game.place[id] !== -1) return;
    const action = inventoryAction(game, id);
    if (action) runCommand(action, false);
    else selectedItem = id;
  }

  function otherInventoryAction() {
    selectedItem = undefined;
    command = '';
    tick().then(() => input?.focus());
  }

  function runCommand(text: string, focusInput: boolean) {
    selectedItem = undefined;
    if (!text) return;
    history = [...history, text];
    historyIndex = history.length;
    draft = '';
    command = '';
    notice = '';
    const result = step(game, text);
    exploration = explore(exploration, result.movements, result.state);
    game = result.state;
    entries = [...entries, { kind: 'command', text }, ...result.output.map((text, i) => ({
      kind: 'story' as const, text,
      art: result.illustrations[i]?.map(a => 'room' in a ? 'rooms/' + a.room : 'items/' + itemAsset(a.item, a.prop))
    }))];
    persist();
    scrollToEnd();
    if (focusInput) input?.focus();
  }

  function handleCommandKey(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (historyIndex === history.length) draft = command;
      historyIndex = Math.max(0, historyIndex - 1);
      command = history[historyIndex] ?? draft;
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      historyIndex = Math.min(history.length, historyIndex + 1);
      command = history[historyIndex] ?? draft;
    } else if (event.key === 'Escape') command = '';
  }

  function toggleDebug() {
    try { localStorage.setItem(debugKey, String(debugMode)); } catch { /* Debug preference is optional. */ }
  }

  function save() {
    try {
      localStorage.setItem(saveKey, JSON.stringify(snapshot()));
      hasSave = true;
      notice = 'Checkpoint saved on this device.';
    } catch { notice = 'Could not save on this device. Use Export save instead.'; }
  }

  function restore() {
    try {
      const text = localStorage.getItem(saveKey);
      if (!text) { notice = 'No checkpoint saved yet.'; return; }
      restoreValue(text);
      notice = 'Checkpoint restored.';
    } catch { notice = 'This checkpoint could not be restored. Your current game is unchanged.'; }
  }

  function exportSave() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `adventure-turn-${game.turns}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice = 'Save exported. Keep the file to continue on another device.';
  }

  async function importSave(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Too large');
      restoreValue(await file.text());
      notice = 'Save imported.';
    } catch { notice = 'That file is not a valid Adventure save. Your current game is unchanged.'; }
    target.value = '';
  }

  function restart() {
    const opening = newGame();
    game = opening.state;
    exploration = restoreExploration(undefined, game);
    showMap = false;
    entries = opening.output.map(text => ({ kind: 'story', text }));
    command = '';
    history = [];
    historyIndex = 0;
    showRestart = false;
    notice = 'A new adventure begins. Your saved checkpoint is still available.';
    persist();
    scrollToEnd();
    input?.focus();
  }

  onMount(() => {
    const updateOnline = () => { online = navigator.onLine; };
    const offerInstall = (event: Event) => { event.preventDefault(); installPrompt = event as typeof installPrompt; };
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('beforeinstallprompt', offerInstall);
    try {
      debugMode = localStorage.getItem(debugKey) === 'true';
      hasSave = !!localStorage.getItem(saveKey);
      const session = localStorage.getItem(sessionKey);
      if (session) { restoreValue(session); notice = 'Your adventure has been resumed.'; }
      else persist();
    } catch { notice = 'Start a new adventure, or import a saved game.'; }
    input?.focus();
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('beforeinstallprompt', offerInstall);
    };
  });
</script>

<svelte:head>
  <title>Classic Adventure (Colossal Cave - 1977)</title>
  <meta name="description" content="Explore the original Colossal Cave Adventure. A classic text adventure, playable offline." />
</svelte:head>

<div class="app-shell">
  <header class="masthead">
    <div class="brand">
      <img class="brand-mark" src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" />
      <div><span class="eyebrow">A journey beneath the surface</span><h1><a class="game-title" href={import.meta.env.BASE_URL + 'history.html'}>Classic Adventure (Colossal Cave - 1977)</a> <span class="version">v{version}</span></h1></div>
    </div>
  </header>

  <main>
    <section class="adventure" aria-label="Colossal Cave Adventure">


      {#if showHelp}
        <aside class="guide" aria-label="How to play">
          <h2>Your words are your tools.</h2>
          <p>Use one or two words: <kbd>NORTH</kbd>, <kbd>TAKE LAMP</kbd>, <kbd>OPEN GRATE</kbd>. Short directions such as <kbd>N</kbd> and <kbd>SW</kbd> work too.</p>
          <p>Try <kbd>LOOK</kbd>, <kbd>INVENTORY</kbd>, <kbd>SCORE</kbd>, or <kbd>HELP</kbd>. Answer questions with <kbd>YES</kbd> or <kbd>NO</kbd>. Use ↑ and ↓ to recall commands.</p>
          <p>Progress resumes automatically on this device. Save a checkpoint before a risky move, or export a file to take your adventure elsewhere.</p>
        </aside>
      {/if}

      <div class="room-view" class:illustrated={!!scene}>
        {#if scene}
          <div class="scene-panel">
            {#key game.location}<RoomScene {game} {scene} {debugMode} ontake={takeObject} darkened={roomDark} />{/key}
          </div>
        {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable expedition log must be keyboard accessible.) -->
      <div bind:this={transcript} class="transcript" role="log" aria-label="Adventure transcript" aria-live="polite" aria-relevant="additions" tabindex="0">
        <div class="opening-label" aria-hidden="true">EXPEDITION LOG <span>350-point edition</span></div>
        {#each entries as entry}
          <div class="entry" class:inventory={entry.art?.[0]?.startsWith('items/')} class:command-entry={entry.kind === 'command'} class:notice-entry={entry.kind === 'notice'}>
            {#if entry.kind === 'command'}<span class="sr-only">Your command: </span>{/if}
            {#each entry.art ?? [] as path}
              {#if path.startsWith('rooms/')}
                <div class="travel-image">
                  <img class="thumbnail" alt="" src={import.meta.env.BASE_URL + path + '.webp'} />
                  <span>{roomTitle(Number(path.slice(6)), debugMode)}</span>
                </div>
              {:else}
                <img class="thumbnail" alt="" src={import.meta.env.BASE_URL + path + '.webp'} />
              {/if}
            {/each}
            <p>{entry.text}</p>
          </div>
        {/each}
        {#if game.ended}<div class="end-note">This expedition has ended. Start a new adventure, or restore a checkpoint.</div>{/if}
      </div>

      </div>

      <div class="inventory-strip" role="region" aria-label="Current inventory">
        {#each carried as item (item.id)}
          <button class="inventory-icon" title={inventoryAction(game, item.id) ?? item.label} aria-label={item.label} disabled={!!game.pending || game.ended} onclick={() => useInventory(item.id)}>
            {#if item.asset}<img src={import.meta.env.BASE_URL + 'items/' + item.asset + '.webp'} alt={item.label} />
            {:else}<span>{item.label}</span>{/if}
          </button>
        {:else}<span class="inventory-empty">Empty Inventory</span>{/each}
      </div>
      <div class="command-area">
        <div class="movement-console">
          <div class="desktop-compass"><Compass location={game.location} paused={!!game.pending && game.pending.kind !== 'instructions'} ended={game.ended} onmove={move} /></div>
          <div class="command-panel">
            {#if directionEcho}<div class="direction-echo" role="status">Sent: <strong>{directionEcho}</strong></div>{/if}
            {#if notice}<p class="save-notice" role="status">{notice}</p>{/if}
            <div class="command-form">
              <label class="input-prompt" for="command"><span aria-hidden="true">›</span><span class="sr-only">Your command</span></label>
              <input
                id="command"
                type="text"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                bind:this={input}
                bind:value={command}
                onkeydown={handleCommandKey}
                placeholder={game.ended ? 'Expedition complete' : 'What will you do?'}
                enterkeyhint="send"
                disabled={game.ended}
              />
              <button class="send-button" type="button" onclick={submit} disabled={!command.trim() || game.ended} aria-label="Submit command">Enter <span aria-hidden="true">↵</span></button>
            </div>
            <div class="mobile-compass"><Compass location={game.location} paused={!!game.pending && game.pending.kind !== 'instructions'} ended={game.ended} onmove={move} /></div>
            <div class="statusbar"><span>Turn <strong>{game.turns}</strong></span><span>Score <strong>{score(game, game.ended)}</strong> / 350</span>{#if debugMode}<span>Location <strong>{game.location}</strong></span>{/if}<span class="autosave-label">{autosaveAvailable ? 'Progress autosaved' : 'Autosave unavailable'}</span></div>
          </div>
        </div>
      </div>
    </section>

    <nav class="tools" aria-label="Game controls">
      <button onclick={openMap}>Map</button>
      <div class="tool-group"><button onclick={save}>Save checkpoint</button><button onclick={restore} disabled={!hasSave}>Restore</button></div>
      <div class="tool-group"><button onclick={exportSave}>Export save</button><button onclick={() => fileInput.click()}>Import save</button><input class="sr-only" type="file" accept=".json,application/json" bind:this={fileInput} onchange={importSave} aria-label="Import saved game" tabindex="-1" /></div>
      <label class="debug-toggle"><input type="checkbox" bind:checked={debugMode} onchange={toggleDebug} /> Debug mode</label>
      <button class="new-game" onclick={() => { showRestart = !showRestart; }} aria-expanded={showRestart}>New adventure</button>
      {#if installPrompt}<button onclick={async () => { await installPrompt?.prompt(); installPrompt = undefined; }}>Install app</button>{/if}
    </nav>
    {#if showRestart}<div class="restart-confirm" role="alert"><p>Begin again? Your current expedition will be replaced. A saved checkpoint will remain available.</p><button onclick={restart}>Begin new adventure</button><button onclick={() => { showRestart = false; }}>Keep exploring</button></div>{/if}
  </main>

  <footer>{#if !online}<span>Offline exploration</span>{/if}<button onclick={() => { showHelp = !showHelp; }} aria-expanded={showHelp}>Field guide</button><span>Based on the original Adventure by William Crowther &amp; Donald Woods.</span><a href="https://github.com/mckoss/ai-adventure" target="_blank" rel="noreferrer">GitHub repository <span aria-hidden="true">↗</span></a></footer>
</div>

{#if selectedItem !== undefined}
  <dialog class="item-actions" use:showItemDialog oncancel={() => selectedItem = undefined} aria-labelledby="item-question">
    <p id="item-question">What do you want to do with the {carried.find(item => item.id === selectedItem)?.label.toLowerCase()}?</p>
    <div>
      {#each inventoryChoices(game, selectedItem) as choice}
        <button onclick={() => runCommand(choice.command, false)}>{choice.label}</button>
      {/each}
      <button onclick={otherInventoryAction}>Type a command</button>
      <button onclick={() => selectedItem = undefined}>Cancel</button>
    </div>
  </dialog>
{/if}

{#if showMap}<svelte:component this={MapComponent} {exploration} location={game.location || game.oldLocation || 1} debug={debugMode} onclose={() => showMap = false} />{/if}
