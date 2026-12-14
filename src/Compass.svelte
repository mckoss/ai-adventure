<script lang="ts">
  import { gameData } from './data';
  export let location: number;
  export let paused = false;
  export let ended = false;
  export let onmap: () => void;
  export let onmove: (command: string) => void;
  let expanded = false;
  const bearings = [
    { short: 'N', name: 'North', code: 45, angle: 0, x: 50, y: 12 },
    { short: 'NE', name: 'Northeast', code: 47, angle: 45, x: 77, y: 23 },
    { short: 'E', name: 'East', code: 43, angle: 90, x: 88, y: 50 },
    { short: 'SE', name: 'Southeast', code: 48, angle: 135, x: 77, y: 77 },
    { short: 'S', name: 'South', code: 46, angle: 180, x: 50, y: 88 },
    { short: 'SW', name: 'Southwest', code: 49, angle: 225, x: 23, y: 77 },
    { short: 'W', name: 'West', code: 44, angle: 270, x: 12, y: 50 },
    { short: 'NW', name: 'Northwest', code: 50, angle: 315, x: 23, y: 23 },
  ];
  const elevations = [{ name: 'Up', code: 29, arrow: '↑' }, { name: 'Down', code: 30, arrow: '↓' }];
  $: motions = new Set((gameData.travel[location] ?? []).flatMap(rule => rule.motions));
  $: vertical = elevations.filter(direction => motions.has(direction.code));
</script>

<nav class="navigation-instrument" class:expanded class:has-vertical={vertical.length > 0} aria-label="Movement compass">
  <div class="instrument-label"><span class:lit={!paused && !ended}></span>BEARING CONTROL</div>
  <div class="instrument-body">
    <div class="rose">
      <svg class="dial" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="91" class="outer-ring" />
        <circle cx="100" cy="100" r="57" class="inner-ring" />
        {#each Array(32) as _, i}
          <path d="M100 11 V16" transform={'rotate(' + i * 11.25 + ' 100 100)'} class="tick" />
        {/each}
        {#each bearings as bearing}
          <path d="M100 43 L111 82 L100 100 L89 82 Z" transform={'rotate(' + bearing.angle + ' 100 100)'} class="rose-point" class:lit-point={motions.has(bearing.code) && !ended} />
        {/each}
        <path d="M100 42 L110 77 L141 59 L123 90 L158 100 L123 110 L141 141 L110 123 L100 158 L90 123 L59 141 L77 110 L42 100 L77 90 L59 59 L90 77 Z" class="star" />
        <path d="M100 42 V158 M42 100 H158 M59 59 L141 141 M141 59 L59 141" class="spokes" />
        <circle cx="100" cy="100" r="8" class="hub" />
      </svg>
      <button class="size-toggle" aria-label={expanded ? 'Collapse compass' : 'Expand compass'} aria-expanded={expanded} onclick={() => expanded = !expanded}>{expanded ? '−' : '+'}</button>
      {#each bearings as bearing}
        <button type="button" class="bearing" class:available={motions.has(bearing.code) && !ended}
          style:left={bearing.x + '%'} style:top={bearing.y + '%'}
          disabled={!motions.has(bearing.code) || paused || ended}
          aria-label={'Move ' + bearing.name.toLowerCase()}
          title={motions.has(bearing.code) ? bearing.name : bearing.name + ' — no route'}
          onclick={() => onmove(bearing.short)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" style:transform={'rotate(' + bearing.angle + 'deg)'}>
            <path d="M12 2 L21 21 L12 16 L3 21 Z" />
          </svg>
          <span>{bearing.short}</span>
        </button>
      {/each}
    </div>
    {#if vertical.length}
      <div class="vertical" aria-label="Vertical movement">
        {#each vertical as direction}
          <button type="button" disabled={paused || ended} aria-label={'Move ' + direction.name.toLowerCase()}
            onclick={() => onmove(direction.name.toUpperCase())}>
            <span aria-hidden="true">{direction.arrow}</span>{direction.name}
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <button class="map-button" type="button" onclick={onmap} aria-label="Map" title="Open cave map">
    <svg viewBox="0 0 32 28" aria-hidden="true"><path class="paper" d="M2 5 11 2 21 6 30 3v20l-9 3-10-4-9 3Z"/><path d="M11 2v20M21 6v20"/><path class="trail" d="m6 16 8-6 4 7 8-5"/><circle cx="26" cy="12" r="2"/></svg>
    <span>Map</span>
  </button>
  <div class="instrument-note">{ended ? 'EXPEDITION COMPLETE' : paused ? 'ANSWER YES / NO · BEARINGS SHOWN' : 'TAP A LIT BEARING · OBSTACLES APPLY'}</div>
</nav>

<style>
  .navigation-instrument { width:268px; max-width:100%; flex:none; color:#d6bc7c; font:10px var(--mono,monospace); padding:10px; border:1px solid #5a6148; border-radius:8px; background:repeating-linear-gradient(0deg,#101b17 0px,#101b17 2px,#13201a 3px,#13201a 4px); box-shadow:inset 0 0 18px #0007; box-sizing:border-box }
  .instrument-label { display:flex; align-items:center; gap:7px; letter-spacing:.15em; font-size:9px }
  .instrument-label > span { width:5px; height:5px; border-radius:50%; background:#53604b }
  .instrument-label > span.lit { background:#e5c37d; box-shadow:0 0 7px #edc77c88 }
  .instrument-body { display:flex; align-items:center; justify-content:center; gap:9px }
  .rose { position:relative; width:190px; height:190px; flex:none }
  .dial { position:absolute; width:100%; height:100% }
  .outer-ring,.inner-ring,.tick,.spokes { fill:none; stroke:#697052; stroke-width:.7 }
  .inner-ring { stroke-dasharray:1 4 }
  .star { fill:#74704a44; stroke:#a69a6466; stroke-width:.7 }
  .rose-point { fill:transparent; stroke:transparent }
  .lit-point { fill:#d4b66b99; stroke:#ffdf8e; stroke-width:.8 }
  .size-toggle { display:none }
  .bearing.available:disabled { opacity:.9 }
  .hub { fill:#d9bd7d; stroke:#18291d; stroke-width:4 }
  .bearing { position:absolute; width:44px; height:44px; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:0; border:1px solid transparent; border-radius:50%; padding:0; background:transparent; color:#53604d; font:10px var(--mono,monospace); touch-action:manipulation }
  .bearing svg { width:19px; height:19px; fill:currentColor; opacity:.55 }
  .bearing.available { color:#ffe2a0; cursor:pointer; border-color:#bca76f88; background:radial-gradient(#c3a45e55,#423e2488); text-shadow:0 0 8px #e2c27b55 }
  .bearing.available svg { opacity:1; filter:drop-shadow(0 0 3px #cbb36a66) }
  .bearing:disabled { cursor:default; opacity:.65 }
  .bearing:hover:enabled,.bearing:active:enabled { border-color:#d5c18b; background:#af9c6138; color:#fff3cb }
  .bearing:focus-visible { outline:2px solid #ffe2a0; outline-offset:0 }
  .vertical { display:flex; flex-direction:column; gap:10px }
  .vertical button { display:flex; flex-direction:column; align-items:center; justify-content:center; min-width:44px; min-height:56px; border:1px solid #b7a16c99; background:#b9a16a12; color:#ffe2a0; border-radius:5px; font:10px var(--mono,monospace); padding:4px; cursor:pointer; touch-action:manipulation }
  .vertical button span { font-size:25px; line-height:1.1 }
  .vertical button:disabled { opacity:.3; cursor:default }
  .vertical button:hover:enabled { background:#af9c6138 }
  .map-button { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; min-height:44px; margin:4px 0; padding:4px 10px; color:#49351f; background:linear-gradient(135deg,#efddba,#cfb27d); border:1px solid #c6aa72; border-radius:4px; box-shadow:inset 0 0 0 2px #f4e4c63b,0 1px 3px #0005; font:600 12px var(--mono,monospace); cursor:pointer; touch-action:manipulation }
  .map-button svg { width:30px; height:26px; fill:none; stroke:currentColor; stroke-width:1.5; stroke-linejoin:round; stroke-linecap:round }
  .map-button .paper { fill:#efddba }.map-button .trail { stroke-dasharray:2 3 }.map-button circle { fill:#8a4b2e }
  .map-button:hover { background:#f3e3c4; color:#302311 }.map-button:focus-visible { outline:2px solid #ffe2a0; outline-offset:3px }
  .instrument-note { font-size:8px; text-align:center; letter-spacing:.04em; color:#a9b095; line-height:1.5 }
  @media(max-width:760px) {
    .navigation-instrument { width:104px; padding:4px; background:#101b17b8; border-color:#b7a16c88; backdrop-filter:blur(3px); box-shadow:0 2px 8px #0005 }
    .navigation-instrument.has-vertical { width:104px }
    .instrument-label,.instrument-note { display:none }
    .instrument-body { gap:4px; flex-direction:column }
    .rose { width:94px; height:94px }
    .bearing { width:24px; height:24px; font-size:7px }
    .bearing svg { width:11px; height:11px }
    .vertical { gap:4px; flex-direction:row }
    .vertical button { min-height:44px; padding:2px }
    .vertical button span { font-size:20px }
    .size-toggle { display:block; position:absolute; z-index:2; left:50%; top:50%; transform:translate(-50%,-50%); width:24px; height:24px; padding:0; border:1px solid #a3956388; border-radius:50%; color:#ffe2a0; background:#19271ee8; font:18px monospace; cursor:pointer }
    .navigation-instrument.expanded { width:200px }
    .navigation-instrument.expanded.has-vertical { width:250px }
    .expanded .instrument-body { flex-direction:row }
    .expanded .vertical { flex-direction:column }
    .expanded .rose { width:190px; height:190px }
    .expanded .bearing { width:44px; height:44px; font-size:10px }
    .expanded .bearing svg { width:19px; height:19px }
    .expanded .size-toggle { width:44px; height:44px }
  }
</style>
