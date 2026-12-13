<script lang="ts">
  import { roomTitles } from './room-titles';
  import { tick } from 'svelte';
  import { gameData } from './data';
  import { createGame, OBJECT as O } from './engine';
  import RoomScene from './RoomScene.svelte';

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
  $: description = gameData.long[room] === '>$<' ? 'Silent transition through the western pit.' : gameData.long[room];
  $: links = [...new Set(gameData.travel[room].map(rule =>
    rule.destination === 303 ? (room === 117 ? 122 : 117) : rule.destination
  ).filter(id => ids.includes(id) && id !== room))];

  async function select(id: number, push = true) {
    if (!ids.includes(id)) id = room;
    if (room !== id) descriptionPane?.scrollTo(0, 0);
    room = id;
    variant = 0;
    if (push && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    await tick();
    const active = grid?.querySelector<HTMLElement>('[aria-current="true"]');
    if (active && (active.offsetTop < grid.scrollTop ||
        active.offsetTop + active.offsetHeight > grid.scrollTop + grid.clientHeight)) {
      grid.scrollTop = active.offsetTop - (grid.clientHeight - active.offsetHeight) / 2;
    }
  }

  function keyboard(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey || (event.target instanceof HTMLInputElement && event.target.type === 'number') ||
        event.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(room + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }
  function restore() { select(Number(location.hash.slice(1)) || 1, false); }
  restore();
</script>

<svelte:head><title>{roomTitles[room]} · Room {room}</title></svelte:head>
<svelte:window onkeydown={keyboard} onhashchange={restore} />
<main>
  <header>
    <div><span class="mark">✧</span> Adventure <span class="edition">/ &nbsp; Art review</span></div>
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
  <div class="overview">
    <div class="stage">
      <RoomScene debugMode={true} {game} scene={description} showItems={objects} />
    </div>
    <aside bind:this={descriptionPane}>
      <small>Honeylight &nbsp; / &nbsp; Room {String(room).padStart(3,'0')}</small>
      <p>{description}</p>
      {#if links.length}
        <div class="links"><small>Travel</small>
          {#each links as id}<button title={roomTitles[id]} onclick={() => select(id)}>{id}</button>{/each}
        </div>
      {/if}
    </aside>
  </div>
  <div class="toolbar">
    <small>All rooms</small>
    {#if variants[room]}
      <select aria-label="Scene state" bind:value={variant}>
        {#each variants[room][1] as name, i}<option value={i}>{name}</option>{/each}
      </select>
    {/if}
    <label><input type="checkbox" bind:checked={objects}/> Show objects</label>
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
  main { margin:auto; max-width:1800px; height:100dvh; padding:0 3vw 2vh; display:grid; grid-template-rows:auto auto auto minmax(155px,1fr) }
  header, nav, .toolbar, .links, label { display:flex; align-items:center; gap:10px }
  header { justify-content:space-between; padding:2vh 0; font:23px Georgia,serif }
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
  .links { flex-wrap:wrap; gap:6px }
  .links small { color:#93a698; margin-right:6px }
  .links button { padding:5px 9px }
  .toolbar { height:58px; font-size:13px }
  .toolbar small { margin-right:auto }
  select { padding:5px }
  section { position:relative; overflow:auto; display:grid; grid-template-columns:repeat(auto-fill,minmax(118px,1fr)); gap:8px; padding:4px; align-content:start; scrollbar-color:#647b68 transparent }
  section button { padding:0; position:relative; aspect-ratio:16/9; border:0; color:white }
  section img { display:block; width:100%; height:100%; border-radius:4px; position:absolute; inset:0 }
  section span { position:absolute; left:4px; bottom:4px; padding:2px 6px; border-radius:3px; background:#090f0ce0; font-size:12px }
  section button:hover, section button[aria-current] { outline:2px solid #efc487; outline-offset:1px }
  section button[aria-current] span { background:#efc487; color:#101714 }
  @media(max-width:800px) {
    header { font-size:18px }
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
