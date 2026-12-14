<script lang="ts">
  import { onMount } from 'svelte';
  import { visibleMap, motionName, type Exploration } from './cave-graph';
  import { positions, port, routeEdge, stubPath, stubLength, NODE_W, NODE_H } from './cave-layout';
  import { roomTitle } from './room-titles';
  export let exploration:Exploration;
  export let location:number;
  export let debug=false;
  export let onclose:()=>void;
  let dialog:HTMLDialogElement;
  let svg:SVGSVGElement;
  let width=800,height=600,scale=1,tx=0,ty=0;
  let selected=location;
  let dragged=false;
  let pressedRoom:number|undefined;
  const pointers=new Map<number,{x:number;y:number}>();
  $: view=visibleMap(exploration,debug,location);
  $: selectedEdges=view.edges.filter(e=>e.from===selected);
  $: selectedStubs=view.stubs.filter(e=>e.from===selected);
  $: visibleRoutes=view.edges.map(edge=>({edge,path:routeEdge(edge)})).sort((a,b)=>Number(a.edge.from===selected||a.edge.to===selected)-Number(b.edge.from===selected||b.edge.to===selected));
  $: exitLabels=[...new Map(view.edges.filter(e=>e.from===selected).map(e=>[e.direction.label,e.direction])).values()];
  const label=(id:number)=>roomTitle(id,debug) ?? 'Passage';
  function abbreviated(id:number) {
    return label(id).replace(/Hall of the /g,'Hall of ').replace(/Chamber/g,'Ch.').replace(/Passage/g,'Pass.').replace(/Mountain/g,'Mt.').replace(/Northeast/g,'NE').replace(/Northwest/g,'NW').replace(/Southeast/g,'SE').replace(/Southwest/g,'SW').replace(/North/g,'N.').replace(/South/g,'S.').replace(/East/g,'E.').replace(/West/g,'W.').replace(/Room/g,'Rm.');
  }
  function lines(id:number) {
    const text=abbreviated(id);if(text.length<20)return [text];
    const words=text.split(' ');let first='';while(words.length && first.length+words[0].length<20)first+=(first?' ':'')+words.shift();
    return [first,words.join(' ')];
  }
  function fit() {
    const points=view.nodes.map(id=>positions[id]);if(!points.length)return;
    const minX=Math.min(...points.map(p=>p.x))-160,maxX=Math.max(...points.map(p=>p.x))+160;
    const minY=Math.min(...points.map(p=>p.y))-140,maxY=Math.max(...points.map(p=>p.y))+140;
    scale=Math.min(1.25,width/(maxX-minX),height/(maxY-minY));
    tx=width/2-(minX+maxX)/2*scale;ty=height/2-(minY+maxY)/2*scale;
  }
  function locate() {const p=positions[location];if(!p)return;selected=location;scale=Math.max(scale,1);tx=width/2-p.x*scale;ty=height/2-p.y*scale;}
  function zoom(factor:number,x=width/2,y=height/2) {const next=Math.max(.08,Math.min(3.5,scale*factor));tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;}
  function point(event:PointerEvent|WheelEvent) {const r=svg.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
  function down(event:PointerEvent) {if(event.button!==0)return;const p=point(event);if(!pointers.size){dragged=false;const node=(event.target as Element).closest('[data-room]');pressedRoom=node?Number(node.getAttribute('data-room')):undefined;}pointers.set(event.pointerId,p);svg.setPointerCapture(event.pointerId);}
  function move(event:PointerEvent) {
    const previous=pointers.get(event.pointerId);if(!previous)return;
    const next=point(event), other=[...pointers.entries()].find(([id])=>id!==event.pointerId)?.[1];
    if(Math.hypot(next.x-previous.x,next.y-previous.y)>2)dragged=true;
    if(other) {
      const oldDistance=Math.hypot(previous.x-other.x,previous.y-other.y),newDistance=Math.hypot(next.x-other.x,next.y-other.y);
      const cx=(previous.x+other.x)/2,cy=(previous.y+other.y)/2;
      if(oldDistance>0)zoom(newDistance/oldDistance,cx,cy);
      tx+=(next.x-previous.x)/2;ty+=(next.y-previous.y)/2;
    } else {tx+=next.x-previous.x;ty+=next.y-previous.y;}
    pointers.set(event.pointerId,next);
  }
  function up(event:PointerEvent) {if(event.type==='pointerup' && !dragged && pointers.size===1 && pressedRoom!==undefined)selected=pressedRoom;pointers.delete(event.pointerId);}
  function wheel(event:WheelEvent) {event.preventDefault();const p=point(event);zoom(Math.exp(-event.deltaY*.002),p.x,p.y);}
  function keys(event:KeyboardEvent) {
    if((event.target as Element).closest('button'))return;
    const deltas:Record<string,[number,number]>={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]};
    if(deltas[event.key]){event.preventDefault();tx+=deltas[event.key][0];ty+=deltas[event.key][1];}
    if(event.key==='+' || event.key==='=')zoom(1.3);if(event.key==='-')zoom(1/1.3);
  }
  onMount(()=>{
    dialog.showModal();
    const resize=new ResizeObserver(([entry])=>{const oldWidth=width,oldHeight=height;width=entry.contentRect.width;height=entry.contentRect.height;if(oldWidth===800 && oldHeight===600)fit();else {tx+=(width-oldWidth)/2;ty+=(height-oldHeight)/2;}});
    resize.observe(svg);svg.addEventListener('wheel',wheel,{passive:false});
    return ()=>{resize.disconnect();svg.removeEventListener('wheel',wheel);};
  });
</script>

<dialog class="cave-map" bind:this={dialog} oncancel={onclose} onkeydown={keys} aria-labelledby="map-title">
  <header><div><h2 id="map-title">Cave map</h2><span>{debug?'Full map · debug':'Your explored cave'} · {view.nodes.length} {view.nodes.length===1?'room':'rooms'}</span></div><button onclick={onclose} aria-label="Close map">Close ×</button></header>
  <nav aria-label="Map controls">
    <button onclick={()=>zoom(1.3)} aria-label="Zoom in">+</button><button onclick={()=>zoom(1/1.3)} aria-label="Zoom out">−</button>
    <button onclick={fit}>Fit map</button><button onclick={locate}>Your location</button><span>{Math.round(scale*100)}%</span>
  </nav>
  <div class="map-canvas">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (This map implements keyboard panning and zoom.) -->
    <svg bind:this={svg} role="application" aria-label="Dungeon map. Drag to pan, pinch or use buttons to zoom." tabindex="0" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onlostpointercapture={up}>
      <defs><marker id="map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#8ca480" /></marker></defs>
      <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
        {#each visibleRoutes as {edge,path} (edge.key)}
          <path class="route" class:special={edge.special} class:highlight={edge.from===selected || edge.to===selected} d={path} marker-end="url(#map-arrow)" data-route={edge.key}><title>{label(edge.from)}: {edge.motions.map(motionName).join(' / ')} → {label(edge.to)}</title></path>

        {/each}
        {#each exitLabels as direction}
          {@const p=port(selected,direction)}
          <text class="exit-label" x={p.x+direction.dx*16+4} y={p.y+direction.dy*16-4}>{direction.label}</text>
        {/each}
        {#each view.stubs as stub}
          {@const p=port(stub.from,stub.direction)}
          <g class="exit-stub" data-from={stub.from}>
            <path d={stubPath(stub.from,stub.direction)} />
            <text class="exit-label" text-anchor={stub.direction.dx<0?'end':stub.direction.dx>0?'start':'middle'} x={p.x+stub.direction.dx*(stubLength(stub.direction)+6)} y={p.y+stub.direction.dy*(stubLength(stub.direction)+8)+3}>{stub.direction.label} ?</text>
          </g>
        {/each}
        {#each view.nodes as id (id)}
          {@const p=positions[id]}
          <g class="room-node" class:current={id===location} class:selected={id===selected} transform={`translate(${p.x} ${p.y})`} data-room={id} role="button" tabindex="0" aria-label={`${label(id)}${debug?' #'+id:''}${id===location?', your current location':''}`} aria-pressed={id===selected}
            onclick={()=>{if(!dragged)selected=id;}} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selected=id;}}}>
            <title>{label(id)}{id===location?' — You are here':''}</title>
            {#if id===location}<rect class="location-halo" x={-NODE_W/2-6} y={-NODE_H/2-6} width={NODE_W+12} height={NODE_H+12} rx="10" />{/if}
            <rect class="room-box" x={-NODE_W/2} y={-NODE_H/2} width={NODE_W} height={NODE_H} rx="5" />
            <text class="room-label" text-anchor="middle">{#each lines(id) as line,i}<tspan x="0" y={lines(id).length===1?4:-3+i*15}>{line}</tspan>{/each}</text>
            {#if debug}<text class="room-id" x={-NODE_W/2+5} y={-NODE_H/2+10}>{id}</text>{/if}
            {#if id===location}<circle cx={NODE_W/2-8} cy={-NODE_H/2+8} r="3" class="you-dot" />{/if}
          </g>
        {/each}
      </g>
    </svg>
    <span class="north" aria-hidden="true">↑ N</span>
  </div>
  <section class="map-details" aria-live="polite" aria-label="Selected room">
    <strong>{label(selected)}{debug?' #'+selected:''}{selected===location?' · You are here':''}</strong>
    <p>{#each selectedEdges as edge,i}{i?' · ':''}{edge.motions.map(motionName).join('/')} → {label(edge.to)}{/each}{#each selectedStubs as stub} · {stub.direction.label} → unexplored{/each}</p>
  </section>
  <p class="map-legend">Glowing room: you · Dashed stubs: unexplored · Arrows: travel direction · Line crossings are not junctions. Routes may require a puzzle or item.</p>
</dialog>

<style>
  .cave-map{position:fixed;inset:8px;width:calc(100vw - 16px);height:calc(100dvh - 16px);max-width:1400px;max-height:none;margin:auto;padding:0;border:1px solid #8d9872;border-radius:10px;background:#101b16;color:#d6dfc8;font:12px ui-monospace,monospace;overflow:hidden}
  .cave-map[open]{display:flex;flex-direction:column}.cave-map::backdrop{background:#000b}
  header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #47503e;gap:10px}h2{font-size:17px;margin:0 0 3px;color:#edc183}header span{font-size:10px;color:#9eaf91}
  button{background:#243128;color:#dbe4c9;border:1px solid #63714f;border-radius:4px;min-height:44px;padding:7px 12px;font:inherit;cursor:pointer}button:focus-visible,.room-node:focus-visible{outline:2px solid #edc183;outline-offset:3px}
  nav{display:flex;gap:6px;align-items:center;padding:6px 10px}nav span{margin-left:auto;color:#a1b294;font-size:10px}
  .map-canvas{position:relative;min-height:0;flex:1;background:radial-gradient(#71866a30 1px,transparent 1px);background-size:24px 24px}
  svg{width:100%;height:100%;display:block;touch-action:none;user-select:none;cursor:grab}svg:active{cursor:grabbing}.north{position:absolute;right:12px;top:10px;pointer-events:none;color:#b5c39b}
  .route{fill:none;stroke:#62795c;stroke-width:1.6;opacity:.28}.route.special{stroke-dasharray:6 4}.route.highlight{stroke:#d8bd77;stroke-width:2.5;opacity:1}
  .exit-stub path{fill:none;stroke:#c2aa70;stroke-dasharray:4 4;stroke-width:2}.exit-label{font:10px ui-monospace,monospace;fill:#d9c58e;paint-order:stroke;stroke:#101b16;stroke-width:3px;pointer-events:none}
  .room-node{cursor:pointer}.room-box{fill:#1b2b21;stroke:#899975;stroke-width:1.5}.room-node.selected .room-box{stroke:#edc183;stroke-width:2.5}.room-node.current .room-box{fill:#34412a;stroke:#f0d185;stroke-width:2.5}
  .room-label{font:11px ui-monospace,monospace;fill:#dce4cb;pointer-events:none}.room-id{font:8px ui-monospace,monospace;fill:#93a180;pointer-events:none}.you-dot{fill:#ffe29a}.location-halo{fill:none;stroke:#ffe29a;stroke-width:3;animation:location-pulse 1.8s ease-in-out infinite;pointer-events:none}
  @keyframes location-pulse{0%,100%{opacity:1}50%{opacity:.15}}@media(prefers-reduced-motion:reduce){.location-halo{animation:none}}
  .map-details{border-top:1px solid #47503e;padding:8px 12px;max-height:100px;overflow:auto}.map-details strong{color:#edc183}.map-details p{margin:5px 0 0;font-size:10px;line-height:1.5}.map-legend{font-size:9px;line-height:1.4;color:#9eaf91;margin:0;padding:4px 12px 8px}
  @media(max-width:500px){nav{gap:4px;padding:4px 6px}button{padding:6px 9px}nav span{font-size:9px}.map-details{max-height:90px}}
</style>
