<script lang="ts">
  import { onMount } from 'svelte';
  import type { RequestItem } from '../scripts/art-backlog';
  export let scene: string;
  export let objectId: number | undefined = undefined;
  export let room: number;
  export let state: number;
  export let renders: { hash: string; version: string }[];
  export let viewed: string | undefined;
  $: endpoint = import.meta.env.BASE_URL + (objectId === undefined ? '__backlog/' : '__object_backlog/');
  type Draft = { action: 'revert' | 'regenerate'; source: string; instructions: string; dirty: boolean };
  let entries: RequestItem[] = [];
  let drafts: Record<string, Draft> = {};
  let ready = false;
  let busy = false;
  let error = '';
  let message = '';
  let showQueue = false;
  $: saved = entries.find(e => e.scene === scene);
  $: draft = drafts[scene] ?? (drafts[scene] = { action: saved?.action ?? 'regenerate', source: saved?.source ?? '', instructions: saved?.instructions ?? '', dirty: false });
  $: pending = Object.values(drafts).some(d => d.dirty);
  onMount(async () => {
    try {
      const response = await fetch(endpoint + 'index.json');
      if (!response.ok) throw new Error('Cannot load the rework backlog');
      entries = await response.json();
      drafts = {};
      ready = true;
    } catch (e) { error = String(e); }
  });
  function changed() { draft.dirty = true; drafts = drafts; message = ''; }
  async function currentHash(asset: string) {
    const response = await fetch(import.meta.env.BASE_URL + (objectId === undefined ? 'rooms/' : 'items/') + asset + '.webp');
    if (!response.ok) throw new Error('Cannot read current image');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
    const all = new Uint8Array(header.length + bytes.length);
    all.set(header); all.set(bytes, header.length);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(n => n.toString(16).padStart(2, '0')).join('');
  }
  async function save(remove = false) {
    const targetScene = scene;
    const targetDraft = draft;
    const targetRoom = room, targetState = state;
    const action = targetDraft.action, source = targetDraft.source, instructions = targetDraft.instructions;
    const expectedUpdatedAt = saved?.updatedAt ?? null;
    busy = true; error = ''; message = '';
    try {
      const entry = { ...(objectId === undefined ? {} : { kind: 'object', object: objectId }), scene: targetScene, room: targetRoom, state: targetState, action, source: source || await currentHash(targetScene), instructions };
      const response = await fetch(endpoint + targetScene, { method: remove ? 'DELETE' : 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry, expectedUpdatedAt }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Save failed');
      entries = [...entries.filter(e => e.scene !== targetScene), ...(remove ? [] : [result])];
      targetDraft.dirty = false;
      drafts = { ...drafts };
      message = remove ? 'Removed from backlog.' : 'Saved to art-backlog/' + (objectId === undefined ? '' : 'objects/') + targetScene + '.json';
    } catch (e) { error = e instanceof Error ? e.message : String(e); }
    finally { busy = false; }
  }
</script>
<svelte:window onbeforeunload={event => { if (pending) { event.preventDefault(); event.returnValue = ''; } }} />
<div class="rework">
  <div class="title"><strong>Image rework</strong><button onclick={() => showQueue = !showQueue}>Backlog ({entries.length})</button></div>
  {#if ready}
    <fieldset disabled={busy}>
      <label>Action<select aria-label="Rework action" bind:value={draft.action} onchange={changed}>
        <option value="regenerate">Generate a new image</option><option value="revert">Revert to selected image</option>
      </select></label>
      <label>{draft.action === 'revert' ? 'Image to restore' : 'Base image'}<select aria-label="Source image" bind:value={draft.source} onchange={changed}>
        <option value="">Current image</option>
        {#if draft.source && !renders.some(r => r.hash === draft.source)}<option value={draft.source}>Saved source · {draft.source.slice(0, 6)}</option>{/if}
        {#each renders as r}<option value={r.hash}>v{r.version} · {r.hash.slice(0, 6)}</option>{/each}
      </select></label>
      {#if viewed}<button onclick={() => { draft.source = viewed!; changed(); }}>Use render I’m viewing</button>{/if}
      <label>Instructions<textarea rows="3" maxlength="12000" placeholder="What should change? What should stay?" bind:value={draft.instructions} oninput={changed}></textarea></label>
      <div class="actions"><button onclick={() => save()}>{saved ? 'Update request' : 'Save request'}</button>
        {#if saved}<button onclick={() => save(true)}>Remove request</button>{/if}
        <span>{draft.dirty ? 'Unsaved draft' : saved ? 'Queued' : ''}</span>
      </div>
    </fieldset>
    <small>Queues {objectId === undefined ? 'background' : 'object'} artwork for later work. No images change now. Drafts stay while you browse; save before closing.</small>
  {/if}
  {#if message}<p role="status">{message}</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if showQueue}<div class="queue">
    {#if !entries.length}<p>No requests yet.</p>{/if}
    {#each entries.slice().sort((a,b) => a.room-b.room) as entry}
      <a href={objectId === undefined ? '#' + entry.room + '/' + entry.state : 'object-review.html?asset=' + entry.scene + '&room=' + entry.room + '&state=' + entry.state}>{objectId === undefined ? 'Room ' + entry.room : 'Object ' + entry.object} · {entry.scene} · {entry.action}</a>
      <p>{entry.instructions || 'No additional instructions'}</p>
    {/each}
  </div>{/if}
</div>
<style>
  .rework { border-top:1px solid #405048; margin-top:18px; padding-top:12px; font:13px system-ui; color:#e8e4d8 }
  .title,.actions { display:flex; align-items:center; justify-content:space-between; gap:8px }
  fieldset { border:0; padding:0; margin:8px 0 }
  label { display:grid; gap:5px; margin:10px 0 }
  button,select,textarea { background:#1e2a24; color:#f1eadb; border:1px solid #54675b; border-radius:5px; padding:8px; font:inherit }
  select,textarea { width:100%; box-sizing:border-box } textarea { resize:vertical }
  button { cursor:pointer } button:disabled { opacity:.5 } small { display:block; color:#b2c3b8; line-height:1.5 }
  p { overflow-wrap:anywhere } [role=alert] { color:#ffb7a1 } a { color:#edc183 } .queue { max-height:220px; overflow:auto; margin-top:15px }
</style>
