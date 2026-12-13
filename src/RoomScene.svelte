<script lang="ts">
  import { OBJECT as O, type GameState } from './engine';
  import { roomItems } from './room-items';

  export let game: GameState;
  export let scene: string;
  let zoom: HTMLDialogElement;
  const base = import.meta.env.BASE_URL;
  $: items = roomItems(game);
</script>

{#snippet illustration()}
  <span class="composition" class:cave={game.location >= 9}>
    <img class="landscape" src={base + 'rooms/' + game.location + '.webp'} alt={scene} width="1344" height="756" />
    {#each items as item (item.id)}
      <span class="prop" data-item={item.id} title={item.label}
        style:left={item.x + '%'} style:top={item.y + '%'} style:width={item.width + '%'}
        class:flat={item.id === O.KEYS || item.id === O.ROD}
        class:lit={item.id === O.LAMP && game.prop[O.LAMP] === 1}
        class:oil={item.id === O.BOTTLE && game.prop[O.BOTTLE] === 2}>
        {#if item.caged}
          <img class="bird" alt="Bird inside the cage" src={base + 'items/8.webp'} />
        {/if}
        <img class="cutout" alt={item.label} src={base + 'items/' + item.asset + '.webp'} />
      </span>
    {/each}
  </span>
{/snippet}

<button class="scene" aria-label="Enlarge room illustration" onclick={() => zoom.showModal()}>
  {@render illustration()}
</button>
<dialog bind:this={zoom} aria-label="Enlarged room illustration">
  <button aria-label="Close illustration" onclick={() => zoom.close()}>
    {@render illustration()}
    <span class="close" aria-hidden="true">×</span>
  </button>
</dialog>

<style>
  button { display:block; padding:0; border:0; background:none; cursor:zoom-in }
  .scene { margin:20px 0 20px 20px }
  .composition { display:block; position:relative; overflow:hidden; border-radius:5px }
  .landscape, .cutout { display:block; width:100%; height:auto }
  .prop { position:absolute; transform:translate(-50%,-100%); isolation:isolate }
  .prop::before {
    content:""; position:absolute; inset:83% -12% -9%;
    background:radial-gradient(ellipse,#140b04e6,transparent 70%);
  }
  .cutout { position:relative; filter:brightness(.91) saturate(.88) drop-shadow(1px 2px 1px #130c0599) }
  .flat { transform:translate(-50%,-100%) scaleY(.68); transform-origin:bottom }
  .cave .cutout { filter:brightness(.74) sepia(.18) drop-shadow(2px 3px 1px #120903bb) }
  .cave .flat .cutout { filter:contrast(1.35) brightness(1.25) drop-shadow(0 2px 1px #140b03) }
  .oil .cutout { filter:sepia(1) brightness(.65) saturate(2) }
  .bird { position:absolute; width:42%; left:28%; bottom:19% }
  .lit::after {
    content:""; position:absolute; inset:20% -44% 3%;
    background:radial-gradient(ellipse,#fffbd0 2%,#ffbc44c4 15%,#ff9f2540 42%,transparent 69%);
    mix-blend-mode:screen;
  }
  dialog { padding:0; border:none; background:transparent; max-width:96vw; max-height:96dvh }
  dialog::backdrop { background:#040806df }
  dialog button { width:min(96vw, 164dvh, 1344px); cursor:zoom-out }
  .close { position:absolute; right:10px; top:10px; background:#101815cc; color:white; font:24px/32px system-ui; width:32px; border-radius:50% }
  @media(max-width:760px) {
    .scene { margin:auto; width:min(100%,49.77dvh) }
    .composition { border-radius:0 }
  }
</style>
