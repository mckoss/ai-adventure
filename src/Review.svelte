<script lang="ts">
  import { roomTitles } from './room-titles';
  import { roomAsset, roomItems } from './room-items';
  import { onMount, tick } from 'svelte';
  import { gameData } from './data';
  import { reviewTravel } from './review-travel';
  import { createGame, OBJECT as O } from './engine';
  import Rework from './Rework.svelte';
  import RoomScene from './RoomScene.svelte';
  import { objectAssets } from './object-assets';

  type Render = { hash: string; version: string };
  const archive = import.meta.env.BASE_URL + '__art/';
  let versions: Record<string, Render[]> = {};
  let unavailable = false;
  let revision = 0;
  let compare = false;
  onMount(async () => {
    try {
      const response = await fetch(archive + 'index.json');
      if (!response.ok) throw new Error();
      versions = await response.json();
    } catch {
      unavailable = true;
    }
  });

  const ids = Object.keys(gameData.long).map(Number);
  const variants: Record<number, [number, string[]]> = {
    8: [O.GRATE, ['Locked', 'Open']],
    9: [O.GRATE, ['Locked', 'Open']],
    17: [O.FISSURE, ['Gap', 'Crystal bridge']],
    27: [O.FISSURE, ['Gap', 'Crystal bridge']],
    23: [O.PLANT2, ['Bare', 'Growing', 'Tall']],
    25: [O.PLANT, ['Seedling', 'Growing', 'Tall']],
    67: [O.PLANT2, ['Bare', 'Growing', 'Tall']],
    94: [O.DOOR, ['Rusty', 'Open']],
    117: [O.CHASM, ['Bridge', 'Collapsed']],
    122: [O.CHASM, ['Bridge', 'Collapsed']],
  };
  let room = 1;
  let titleQuery = '';
  $: titleMatches = titleQuery.trim()
    ? ids.filter(id => roomTitles[id].toLowerCase().includes(titleQuery.trim().toLowerCase()))
    : [];
  function searchTitle(event: SubmitEvent) {
    event.preventDefault();
    if (titleMatches.length) {
      select(titleMatches[0]);
      titleQuery = '';
    }
  }
  let objects = true;
  let variant = 0;
  let grid: HTMLElement;
  let descriptionPane: HTMLElement;

  function preview(id: number, state: number) {
    const game = createGame();
    game.location = id;
    const change = variants[id];
    if (change) game.prop[change[0]] = id === 25 ? state * 2 : state;
    if (change?.[0] === O.CHASM && state) game.place[O.TROLL] = game.fixed[O.TROLL] = 0;
    if (id === 120) {
      game.place[O.DRAGON] = game.place[O.RUG] = id;
      game.prop[O.DRAGON] = 2;
    }
    return game;
  }
  $: game = preview(room, variant);
  $: overlays = roomItems(game).flatMap(item => item.caged ? [item, { id: O.BIRD, asset: '8' }] : [item]);
  $: previous = versions[roomAsset(game)] ?? [];
  $: selected = previous[revision - 1];
  $: comparing = compare && selected !== undefined;
  $: description = gameData.long[room] === '>$<' ? 'Silent transition through the western pit.' : gameData.long[room];
  $: links = reviewTravel(room);

  async function select(id: number, push = true, sceneState = 0) {
    if (!ids.includes(id)) id = room;
    if (room !== id) descriptionPane?.scrollTo(0, 0);
    room = id;
    variant = variants[id]?.[1][sceneState] ? sceneState : 0;
    // Continue comparing as the reviewer moves through the sequence.
    revision = compare ? 1 : 0;
    if (push && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    await tick();
    const active = grid?.querySelector<HTMLElement>('[aria-current="true"]');
    if (active && (active.offsetTop < grid.scrollTop ||
        active.offsetTop + active.offsetHeight > grid.scrollTop + grid.clientHeight)) {
      grid.scrollTop = active.offsetTop - (grid.clientHeight - active.offsetHeight) / 2;
    }
  }

  function keyboard(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey || (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) ||
        (event.target instanceof HTMLSelectElement && event.target.matches(':focus-visible')) || document.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(room + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }
  function restore() { const [id, state] = location.hash.slice(1).split('/').map(Number); select(id || 1, false, state || 0); }
  restore();
</script>

<svelte:head><title>{roomTitles[room]} · Room {room}</title></svelte:head>
<svelte:window onkeydown={keyboard} onhashchange={restore} />
<main>
  <header>
    <div><span class="mark">✧</span> Adventure <span class="edition">/ &nbsp; Art review · v{__APP_VERSION__}</span></div>
    <form class="title-search" role="search" onsubmit={searchTitle}>
      <input type="search" aria-label="Search room titles" placeholder="Find a room by title…"
        list="room-title-matches" autocomplete="off" bind:value={titleQuery} />
      <datalist id="room-title-matches">
        {#each titleMatches as id}<option value={roomTitles[id]}>Room {id}</option>{/each}
      </datalist>
      <button disabled={!titleMatches.length}>Go</button>
      {#if titleQuery.trim() && !titleMatches.length}<span role="status">No matching rooms</span>{/if}
    </form>
    <nav>
      <button disabled={room === 1} onclick={() => select(room-1)} aria-label="Previous room">← <span>Previous</span></button>
      <input type="number" aria-label="Room number" min="1" max={ids.length} value={room}
        onfocus={e => e.currentTarget.select()}
        onchange={e => {select(e.currentTarget.valueAsNumber); e.currentTarget.value = String(room)}}
        onkeydown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <span class="total">/ {ids.length}</span>
      <button disabled={room === ids.length} onclick={() => select(room+1)} aria-label="Next room"><span>Next</span> →</button>
    </nav>
  </header>
  <div class="history">
    <small>Render</small>
    {#if previous.length}
      <select aria-label="Image version" bind:value={revision}>
        {#if !comparing}<option value={0}>Current</option>{/if}
        {#each previous as render, i}
          <option value={i + 1}>v{render.version} · {render.hash.slice(0, 6)}</option>
        {/each}
      </select>
      <button aria-pressed={comparing} onclick={() => {
        compare = !compare;
        revision = compare ? revision || 1 : 0;
      }}>{comparing ? 'Single view' : 'Compare'}</button>
    {:else}
      {#if compare}<button onclick={() => { compare = false; revision = 0 }}>Single view</button>{/if}
      <span>{unavailable ? 'History unavailable' : 'Current only'}</span>
    {/if}
  </div>
  <div class="overview" class:comparing>
    {#if comparing || !selected}
      <div class="stage">
        <RoomScene debugMode={true} {game} scene={description} showItems={objects && !comparing} />
        {#if comparing}<span class="caption">Current</span>{/if}
      </div>
    {/if}
    {#if selected}
      <a class="stage historic" href={archive + selected.hash} target="_blank" rel="noreferrer">
        <img src={archive + selected.hash} alt={description} />
        <span class="heading">{roomTitles[room]}</span>
        <span class="caption">v{selected.version}</span>
      </a>
    {/if}
    <aside bind:this={descriptionPane}>
      <small>Honeylight &nbsp; / &nbsp; Room {String(room).padStart(3,'0')}</small>
      <details><summary>Room description and travel</summary>
      <p>{description}</p>
      {#if links.length}
        <div class="links"><small>Travel</small>
          {#each links as { id, directive }}<button title={roomTitles[id]} onclick={() => select(id)}>{directive} · {id}</button>{/each}
        </div>
      {/if}
      </details>
      <div class="object-links" role="group" aria-label="Objects in this room">
        <small>Object overlays</small>
        {#each overlays as item}
          <a href={'object-review.html?asset=' + item.asset + '&room=' + room + '&state=' + variant} target="_blank" rel="noreferrer">{objectAssets[item.asset]?.label ?? 'Object ' + item.id} ↗</a>
        {:else}<span>No object overlays in this room state.</span>{/each}
      </div>
      <Rework scene={roomAsset(game)} {room} state={variant} renders={previous} viewed={selected?.hash} />
    </aside>
  </div>
  <div class="toolbar">
    <small>All rooms</small>
    {#if variants[room]}
      <select aria-label="Scene state" bind:value={variant} onchange={() => { revision = 0; compare = false }}>
        {#each variants[room][1] as name, i}<option value={i}>{name}</option>{/each}
      </select>
    {/if}
    {#if selected}
      <span>Backgrounds only</span>
    {:else}
      <label><input type="checkbox" bind:checked={objects}/> Show objects</label>
    {/if}
  </div>
  <section aria-label="Room thumbnails" bind:this={grid}>
    {#each ids as id}
      <button title={roomTitles[id]} aria-label={'View room ' + id} aria-current={room === id ? 'true' : undefined} onclick={() => select(id)}>
        <img src={import.meta.env.BASE_URL + 'rooms/' + id + '.webp'} alt="" loading="lazy" />
        <span>{id}</span>
      </button>
    {/each}
  </section>
</main>

<style>
  :global(body) { margin:0; background:#101714; color:#f1eadb; font:15px system-ui,sans-serif }
  * { box-sizing:border-box }
  main { margin:auto; max-width:1800px; height:100dvh; padding:0 3vw 2vh; display:grid; grid-template-rows:auto auto auto auto minmax(155px,1fr) }
  header, nav, .toolbar, .links, label { display:flex; align-items:center; gap:10px }
  header { justify-content:space-between; padding:2vh 0; font:23px Georgia,serif }
  header { flex-wrap:wrap; gap:12px }
  .title-search { display:flex; align-items:center; gap:6px; margin-left:auto; font:13px system-ui }
  .title-search input { width:220px; min-width:0; background:#1e2a24; border:1px solid #405048; border-radius:5px; padding:9px; color:#f1eadb }
  .title-search span { color:#b2c3b8; font-size:12px }
  .mark, small { color:#edc183 }
  .edition { font:15px system-ui; margin-left:8px; color:#aab7ab }
  nav, input, button, select, small { font:13px ui-monospace,monospace; color:inherit }
  small { font-size:12px; letter-spacing:.12em; color:#e3bc86; text-transform:uppercase }
  button, select, input[type=number] { background:#1e2a24; border:1px solid #405048; border-radius:5px; padding:9px 13px; cursor:pointer }
  input[type=number] { color:#f0e9d1; text-align:center; width:56px; padding:9px 3px; appearance:textfield }
  input::-webkit-inner-spin-button { appearance:none }
  input[type=checkbox] { accent-color:#e5b875 }
  .total, label { color:#b2c3b8 }
  button:disabled { opacity:.4; cursor:default }
  button:hover:enabled { border-color:#ffd097 }
  :focus-visible { outline:2px solid #ffdf96; outline-offset:2px }
  .overview { display:grid; grid-template-columns:minmax(0,1.9fr) minmax(0,1fr); gap:3vw; height:min(53vh,34vw) }
  .stage { align-self:center; width:min(100%,94.22vh); margin:auto }
  .stage :global(.scene) { width:100%; margin:0 }
  aside { overflow:auto; padding:1em 1em 1em 0; scrollbar-color:#677564 transparent }
  p { font:clamp(15px,1.25vw,21px)/1.55 Georgia,serif; margin:1em 0; color:#eee8d9 }
  summary { cursor:pointer; color:#cbd4c6; margin-top:10px; font-size:13px }
  .links { flex-wrap:wrap; gap:6px }
  .links small { color:#93a698; margin-right:6px }
  .links button { padding:5px 9px }
  .object-links { display:grid; gap:8px; margin-top:16px; font-size:13px }
  .object-links a { color:#edc183; padding:6px 0 }
  .object-links span { color:#b2c3b8 }
  .toolbar { height:58px; font-size:13px }
  .toolbar small { margin-right:auto }
  select { padding:5px }
  section { position:relative; overflow:auto; display:grid; grid-template-columns:repeat(auto-fill,minmax(118px,1fr)); gap:8px; padding:4px; align-content:start; scrollbar-color:#647b68 transparent }
  section button { padding:0; position:relative; aspect-ratio:16/9; border:0; color:white }
  section img { display:block; width:100%; height:100%; border-radius:4px; position:absolute; inset:0 }
  section span { position:absolute; left:4px; bottom:4px; padding:2px 6px; border-radius:3px; background:#090f0ce0; font-size:12px }
  section button:hover, section button[aria-current] { outline:2px solid #efc487; outline-offset:1px }
  section button[aria-current] span { background:#efc487; color:#101714 }
  .history { display:flex; align-items:center; gap:10px; height:42px; margin-bottom:8px; color:#cbd4c6; font-size:13px }
  .history button { padding:6px 12px; color:#f1d8af }
  .stage { position:relative }
  .historic img { width:100%; display:block; aspect-ratio:16/9; border-radius:5px }
  .heading { position:absolute; inset:0 0 auto; color:#fff4dc; padding:.65em .9em 1.3em;
    font:clamp(16px,1.65vw,25px)/1.2 Georgia,serif; background:linear-gradient(#0c0d0bd6,transparent) }
  .caption { position:absolute; bottom:8px; left:10px; background:#101714e8; color:#f5d390;
    padding:4px 9px; font:13px monospace; border-radius:3px; pointer-events:none }
  .comparing { grid-template-columns:1fr 1fr; height:auto; gap:12px }
  .comparing .stage { max-width:78vh }
  .comparing aside { grid-column:1/-1; max-height:35vh; padding:0 }
  .comparing p { font-size:14px; margin:.3em 0 }
  .toolbar span { font-size:12px; color:#b2c3b8 }
  @media(max-width:800px) {
    header { font-size:18px }
    .title-search { order:3; width:100%; margin:0 }
    .title-search input { flex:1; width:0 }
    .history { gap:5px }
    .history small { display:none }
    .comparing .stage { display:block; margin-bottom:8px; max-width:45vh }
    .comparing aside { max-height:35vh }
    .edition, nav button span { display:none }
    nav { gap:5px }
    nav button { padding:8px 10px }
    .overview { height:auto; display:block }
    .stage { width:min(100%,62vh) }
    aside { max-height:26vh; padding:.6em 0 }
    p { margin:.45em 0; font-size:14px }
    section { grid-template-columns:repeat(auto-fill,minmax(87px,1fr)) }
    .toolbar { height:46px; gap:4px }
    small { letter-spacing:.04em }
  }
</style>
