<script lang="ts">
  import { onMount } from 'svelte';
  import { objectAssets } from './object-assets';
  import { roomTitles } from './room-titles';
  import Rework from './Rework.svelte';
  const params = new URLSearchParams(location.search);
  const asset = params.get('asset') ?? '';
  const object = Object.hasOwn(objectAssets, asset) ? objectAssets[asset] : undefined;
  const requestedRoom = Number(params.get('room'));
  const room = Number.isInteger(requestedRoom) && roomTitles[requestedRoom] ? requestedRoom : 1;
  const requestedState = Number(params.get('state'));
  const state = [0, 1, 2].includes(requestedState) ? requestedState : 0;
  const base = import.meta.env.BASE_URL;
  const archive = base + '__object_art/';
  let renders: { hash: string; version: string }[] = [];
  let viewed = '';
  let historyUnavailable = false;
  onMount(async () => {
    try {
      const response = await fetch(archive + 'index.json');
      if (!response.ok) throw new Error();
      renders = (await response.json())[asset] ?? [];
    } catch { historyUnavailable = true; }
  });
</script>
<svelte:head><title>{object?.label ?? 'Unknown object'} · Object review</title></svelte:head>
<main>
  <header><a href={'review.html#' + room + '/' + state}>← {roomTitles[room]}</a><span>Object review · v{__APP_VERSION__}</span></header>
  {#if object}
    <h1>{object.label}</h1>
    <p>This overlay is shared across rooms. A regeneration changes this image everywhere it appears. Preserve its transparent background.</p>
    <div class="layout">
      <div>
        <label>Render <select aria-label="Object image version" bind:value={viewed}>
          <option value="">Current</option>
          {#each renders as render}<option value={render.hash}>v{render.version} · {render.hash.slice(0, 6)}</option>{/each}
        </select></label>
        <div class="preview"><img src={viewed ? archive + viewed : base + 'items/' + asset + '.webp'} alt={object.label} /></div>
        {#if historyUnavailable}<small>Image history unavailable.</small>{/if}
      </div>
      <Rework scene={asset} objectId={object.id} {room} {state} {renders} viewed={viewed || undefined} />
    </div>
  {:else}<h1>Unknown object image</h1><p>Open an object link from the room review.</p>{/if}
</main>
<style>
  :global(body) { margin:0; background:#101714; color:#f1eadb; font:15px/1.5 system-ui,sans-serif }
  main { max-width:1000px; margin:auto; padding:24px }
  header { display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; color:#b2c3b8 }
  a { color:#edc183; display:inline-block; min-height:44px }
  h1 { font:28px Georgia,serif } p { max-width:65ch; color:#b2c3b8 }
  .layout { display:grid; grid-template-columns:1fr 1fr; gap:30px }
  .preview { margin-top:12px; height:360px; display:grid; place-items:center; border:1px solid #54675b; border-radius:8px; background:repeating-conic-gradient(#34423a 0% 25%,#26342c 0% 50%) 50% / 24px 24px }
  img { max-width:95%; max-height:340px; object-fit:contain }
  select { color:#f1eadb; background:#1e2a24; border:1px solid #54675b; border-radius:5px; min-height:44px; padding:8px }
  @media(max-width:650px) { main { padding:16px } .layout { grid-template-columns:1fr; gap:10px } .preview { height:240px } img { max-height:220px } }
</style>
