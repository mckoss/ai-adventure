<script lang="ts">
  import { objectLabel, takeCommand } from './object-controls';
  import { roomTitle } from './room-titles';
  import { OBJECT as O, type GameState } from './engine';
  import { roomAsset, roomItems, roomActors } from './room-items';

  export let game: GameState;
  export let scene: string;
  export let debugMode = false;
  export let showItems = true;
  export let darkened = false;
  export let ontake: ((id: number) => void) | undefined = undefined;
  let zoom: HTMLDialogElement;
  const base = import.meta.env.BASE_URL;
  $: items = showItems ? [
    ...roomItems(game).map(item=>({...item,key:`object-${item.id}`,actor:false})),
    ...roomActors(game),
  ].sort((a,b)=>(a.id===O.RUG?0:a.y)-(b.id===O.RUG?0:b.y)) : [];
</script>

{#snippet illustration(enlarged = false)}
  <span class="composition" class:cave={game.location >= 9} class:darkened>
    <button class="background" aria-label={enlarged ? 'Close illustration' : 'Enlarge room illustration'} onclick={() => enlarged ? zoom.close() : zoom.showModal()}>
    <img class="landscape" src={base + 'rooms/' + roomAsset(game) + '.webp'} alt={scene} width="1344" height="756" />
    <span class="room-title">{roomTitle(game.location, debugMode)}</span>
    </button>
    {#each items as item (item.key)}
      <span class="prop" data-item={item.id} data-actor={item.actor?item.key:undefined} title={item.label}
        style:left={item.x + '%'} style:top={item.y + '%'} style:width={item.width + '%'}
        class:flat={item.id === O.KEYS || item.id === O.ROD || item.id === O.ROD2}
        class:lean={item.id === O.PLANT2 && game.location === 67 && game.prop[O.PLANT2] === 2}
        class:gold={item.id === O.GOLD}
        class:lit={item.id === O.LAMP && game.prop[O.LAMP] === 1}>
        {#if item.caged}
          <img class="bird" alt="Bird inside the cage" src={base + 'items/8.webp'} />
        {/if}
        <img class="cutout" alt={item.label} src={base + 'items/' + item.asset + '.webp'} />
        {#if !item.actor && ontake && takeCommand(item.id) && !('room' in item && item.room !== game.location)}
          <button class="take-object" aria-label={'Take ' + objectLabel(item.id)} title={'Take ' + objectLabel(item.id)}
            disabled={darkened || !!game.pending || game.ended} onclick={() => ontake?.(item.id)}></button>
        {/if}
      </span>
    {/each}
  </span>
{/snippet}

<div class="scene">
  {@render illustration()}
</div>
<dialog bind:this={zoom} aria-label="Enlarged room illustration">
  <div class="enlarged">
    {@render illustration(true)}
    <button class="close" aria-label="Close enlarged view" onclick={() => zoom.close()}>×</button>
  </div>
</dialog>

<style>
  button { display:block; padding:0; border:0; background:none; cursor:zoom-in }
  .scene { margin:20px 0 20px 20px }
  .background { width:100% }
  .composition { display:block; position:relative; overflow:hidden; border-radius:5px }
  .composition.darkened { filter:brightness(.05) }
  .landscape, .cutout { display:block; width:100%; height:auto }
  .room-title {
    position:absolute; inset:0 0 auto; text-align:left; z-index:1;
    padding:.65em .9em 1.3em; color:#fff4dc; text-shadow:0 1px 4px #120b03;
    background:linear-gradient(#0c0d0bd6,transparent);
    font:clamp(16px,1.65vw,25px)/1.2 Georgia,serif;
  }
  .prop { pointer-events:none; position:absolute; transform:translate(-50%,-100%); isolation:isolate }
  .prop::before {
    content:""; position:absolute; inset:83% -12% -9%;
    background:radial-gradient(ellipse,#140b04e6,transparent 70%);
  }
  .cutout { position:relative; filter:brightness(.91) saturate(.88) drop-shadow(1px 2px 1px #130c0599) }
  .take-object { pointer-events:auto; position:absolute; z-index:2; left:50%; top:50%; transform:translate(-50%,-50%); width:100%; height:100%; min-width:44px; min-height:44px; cursor:grab; border-radius:5px }
  .take-object:hover:enabled, .take-object:focus-visible { outline:2px solid #edc183; background:#edc18322 }
  .take-object:disabled { cursor:default }
  .lean .cutout { transform:rotate(26deg); transform-origin:bottom center }
  .flat .take-object { min-height:65px }
  .flat { transform:translate(-50%,-100%) scaleY(.68); transform-origin:bottom }
  .cave .cutout { filter:brightness(.74) sepia(.18) drop-shadow(2px 3px 1px #120903bb) }
  .gold .cutout, .cave .gold .cutout { filter:drop-shadow(2px 3px 1px #120903bb) }
  .cave .flat .cutout { filter:contrast(1.35) brightness(1.25) drop-shadow(0 2px 1px #140b03) }
  .bird { position:absolute; width:42%; left:28%; bottom:19% }
  .lit::after {
    content:""; position:absolute; inset:20% -44% 3%;
    background:radial-gradient(ellipse,#fffbd0 2%,#ffbc44c4 15%,#ff9f2540 42%,transparent 69%);
    mix-blend-mode:screen;
  }
  dialog { padding:0; border:none; background:transparent; max-width:96vw; max-height:96dvh }
  dialog::backdrop { background:#040806df }
  dialog .enlarged { width:min(96vw, 164dvh, 1344px); }
  .close { cursor:pointer; z-index:3; padding:0; border:0; position:absolute; right:10px; top:10px; background:#101815cc; color:white; font:24px/32px system-ui; width:32px; border-radius:50% }
  @media(max-width:760px) {
    .scene { margin:auto; width:min(100%,49.77dvh) }
    .composition { border-radius:0 }
  }
</style>
