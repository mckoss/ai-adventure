<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Exploration } from './cave-graph';
  import { exitView, mapExits, conditionText, type Outcome } from './map-exits';
  import { positions, port, routeEdge, routedEdge, stubPath, stubEnd, NODE_RADIUS } from './cave-layout';
  import { mapRoomLabel } from './map-labels';
  import { roomTitle } from './room-titles';
  export let exploration:Exploration;
  export let location:number;
  export let debug=false;
  export let onclose:()=>void;
  let dialog:HTMLDialogElement;
  let svg:SVGSVGElement;
  let width=800,height=600,scale=1,tx=0,ty=0;
  let selected=location;
  let selectedExit:string|null=null;
  let selectedOutcome:number|null=null;
  let dragged=false;
  let pressedRoom:number|undefined;
  let pressedExit:string|undefined;
  let pressedOutcome:number|undefined;
  const pointers=new Map<number,{x:number;y:number}>();
  $: view=exitView(exploration,debug,location);
  $: exits=view.exits.filter(e=>e.exit.from===selected);
  $: selectedData=exits.find(e=>e.exit.key===selectedExit);
  $: active=view.routes.filter(r=>r.from===selected && (!selectedExit || r.exit===selectedExit) && (selectedOutcome===null || r.to===selectedOutcome));
  $: activeKeys=new Set(active.map(r=>r.key));
  $: destinations=new Set(active.map(r=>r.to));
  $: outcomeRows=groupOutcomes(selectedData?.known??[]);
  const colors=['#edc575','#7ed9bd','#8dbef4','#dba2ee','#f4a391','#c3dd83','#e9b6ce','#98d5e5'];
  function color(key:string){return colors[Math.max(0,exits.findIndex(e=>e.exit.key===key))%colors.length];}
  function groupOutcomes(outcomes:Outcome[]){
    const groups=new Map<string,{to:number;message?:number;conditions:string[];notes:string[]}>();
    for(const o of outcomes){const key=`${o.to}:${o.message??''}`,row=groups.get(key)??{to:o.to,message:o.message,conditions:[],notes:[]};const condition=conditionText(o.guards);if(!row.conditions.includes(condition))row.conditions.push(condition);if(o.note && !row.notes.includes(o.note))row.notes.push(o.note);groups.set(key,row);}
    return [...groups.values()];
  }
  function chooseRoom(id:number){selected=id;selectedExit=null;selectedOutcome=null;}
  async function chooseExit(key:string,to:number|null=null){selectedExit=key;selectedOutcome=to;await tick();fitExit();}
  function fitExit(){
    const points=[positions[selected],...active.flatMap(r=>routedEdge(r).points)];
    fitPoints(points,1.3);
  }
  const label=(id:number)=>roomTitle(id,debug) ?? 'Passage';
  function fitPoints(points:{x:number;y:number}[],maxScale=1.25){
    if(!points.length)return;
    const minX=Math.min(...points.map(p=>p.x))-90,maxX=Math.max(...points.map(p=>p.x))+90;
    const minY=Math.min(...points.map(p=>p.y))-90,maxY=Math.max(...points.map(p=>p.y))+90;
    scale=Math.min(maxScale,width/(maxX-minX),height/(maxY-minY));
    tx=width/2-(minX+maxX)/2*scale;ty=height/2-(minY+maxY)/2*scale;
  }
  function fit(){fitPoints(view.nodes.map(id=>positions[id]));}
  function locate(){const p=positions[location];if(!p)return;chooseRoom(location);scale=Math.max(scale,1);tx=width/2-p.x*scale;ty=height/2-p.y*scale;}
  function zoom(factor:number,x=width/2,y=height/2) {const next=Math.max(.08,Math.min(3.5,scale*factor));tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;}
  function point(event:PointerEvent|WheelEvent) {const r=svg.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
  function down(event:PointerEvent) {if(event.button!==0)return;const p=point(event);if(!pointers.size){dragged=false;const node=(event.target as Element).closest('[data-room]');pressedRoom=node?Number(node.getAttribute('data-room')):undefined;const exit=(event.target as Element).closest('[data-exit]');pressedExit=exit?.getAttribute('data-exit')??undefined;pressedOutcome=exit?.hasAttribute('data-to')?Number(exit.getAttribute('data-to')):undefined;}pointers.set(event.pointerId,p);svg.setPointerCapture(event.pointerId);}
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
  function up(event:PointerEvent) {if(event.type==='pointerup' && !dragged && pointers.size===1 && pressedRoom!==undefined)chooseRoom(pressedRoom);else if(event.type==='pointerup' && !dragged && pointers.size===1 && pressedExit)void chooseExit(pressedExit,pressedOutcome??null);pointers.delete(event.pointerId);}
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
        {#each view.routes.filter(r=>!activeKeys.has(r.key)) as route (route.key)}
          <path class="route context-route" d={routeEdge(route)} marker-end="url(#map-arrow)" data-route={route.key} />
        {/each}
        {#each active as route (route.key)}
          <g data-exit={route.exit} data-to={route.to} role="button" tabindex="0" aria-label={'Trace '+mapExits.find(e=>e.key===route.exit)?.command+' exit to '+label(route.to)} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void chooseExit(route.exit,route.to);}}}>
            <path class="route-hit" d={routeEdge(route)} />
            <path class="route highlight" style:stroke={color(route.exit)} d={routeEdge(route)} marker-end="url(#map-arrow)" data-route={route.key} data-from={route.from} data-to={route.to} />
          </g>
        {/each}
        {#each view.exits.filter(e=>e.unexplored) as item (item.exit.key)}
          {@const end=stubEnd(item.exit)}
          <g class="exit-stub" class:muted={item.exit.from!==selected || !!selectedExit && item.exit.key!==selectedExit} data-from={item.exit.from}>
            <path d={stubPath(item.exit)} />
            <text class="exit-label" x={end.x+5} y={end.y+4}>?</text>
          </g>
        {/each}
        {#each view.nodes as id (id)}
          {@const p=positions[id]}
          <g class="room-node" class:current={id===location} class:selected={id===selected} class:destination={destinations.has(id)} transform={`translate(${p.x} ${p.y})`} data-room={id} role="button" tabindex="0" aria-label={`${label(id)}${debug?' #'+id:''}${id===location?', your current location':''}`} aria-pressed={id===selected}
            onclick={()=>{if(!dragged)chooseRoom(id);}} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();chooseRoom(id);}}}>
            <title>{label(id)}{id===location?' — You are here':''}</title>
            {#if id===location}<circle class="location-halo" r={NODE_RADIUS+6} />{/if}
            <circle class="room-box" r={NODE_RADIUS} />
            <text class="room-label" text-anchor="middle" y="4">{mapRoomLabel(id,debug)}</text>
            {#if debug}<text class="room-id" text-anchor="middle" x="0" y={-NODE_RADIUS+18}>{id}</text>{/if}
            {#if id===location}<circle cx="0" cy={NODE_RADIUS-13} r="3" class="you-dot" />{/if}
          </g>
        {/each}
        {#each exits as item (item.exit.key)}
          {@const p=port(item.exit)}
          <g class="exit-port" class:muted={!!selectedExit && selectedExit!==item.exit.key} data-exit={item.exit.key} role="button" tabindex="0" aria-label={'Select '+item.exit.command+' exit'} aria-pressed={selectedExit===item.exit.key} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void chooseExit(item.exit.key);}}}>
            <title>{item.exit.command}</title>
            <circle class="port-hit" cx={p.x} cy={p.y} r="13" />
            <circle class="port-dot" cx={p.x} cy={p.y} r="5" style:fill={color(item.exit.key)} />
          </g>
        {/each}
      </g>
    </svg>
    <span class="north" aria-label="North is up" title="North is up">↑</span>
  </div>
  <section class="map-details" aria-live="polite" aria-label="Selected room">
    <strong>{label(selected)}{debug?' #'+selected:''}{selected===location?' · You are here':''}</strong>
    <div class="exit-choices" aria-label="Room exits">
      {#each exits as item}
        <button class:chosen={selectedExit===item.exit.key} style:--exit-color={color(item.exit.key)} aria-label={'Select '+item.exit.command+' exit'} aria-pressed={selectedExit===item.exit.key} onclick={()=>chooseExit(item.exit.key)} title={item.exit.command}>
          {item.exit.special?item.exit.command:({43:'→',44:'←',45:'↑',46:'↓',47:'↗',48:'↘',49:'↙',50:'↖'} as Record<number,string>)[item.exit.motion]}
        </button>
      {/each}
      {#if selectedExit}<button onclick={()=>{selectedExit=null;selectedOutcome=null;}}>All exits</button>{/if}
    </div>
    {#if selectedData}
      <p class="selected-command"><strong>{selectedData.exit.command}</strong>{selectedData.exit.outcomes.length>1?' · Conditional outcomes':''}</p>
      <ul class="outcomes">
        {#each outcomeRows as outcome}
          <li><button onclick={()=>chooseExit(selectedData!.exit.key,outcome.to)} aria-label={'Trace '+(outcome.to===selected?'blocked outcome':label(outcome.to))}>{outcome.to===selected?'Blocked / returns here':label(outcome.to)}</button><span>{outcome.conditions.join(' OR ')}{outcome.notes.length?' · '+outcome.notes.join(' '):''}</span></li>
        {/each}
        {#if selectedData.unexplored}<li>Untraveled outcome — destination hidden.</li>{/if}
      </ul>
    {:else}<p>Choose an exit to trace it. Only outgoing routes are highlighted.</p>{/if}
  </section>
  <p class="map-legend">Glowing room: you · Colored tracks: selected room’s exits · Dashed stubs: unexplored · Crossings are not junctions.</p>
</dialog>

<style>
  .cave-map{position:fixed;inset:8px;width:calc(100vw - 16px);height:calc(100dvh - 16px);max-width:1400px;max-height:none;margin:auto;padding:0;border:1px solid #8d9872;border-radius:10px;background:#101b16;color:#d6dfc8;font:12px ui-monospace,monospace;overflow:hidden}
  .cave-map[open]{display:flex;flex-direction:column}.cave-map::backdrop{background:#000b}
  header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #47503e;gap:10px}h2{font-size:17px;margin:0 0 3px;color:#edc183}header span{font-size:10px;color:#9eaf91}
  button{background:#243128;color:#dbe4c9;border:1px solid #63714f;border-radius:4px;min-height:44px;padding:7px 12px;font:inherit;cursor:pointer}button:focus-visible{outline:2px solid #edc183;outline-offset:3px}.room-node,.exit-port,[data-exit]{outline:none}.room-node:focus-visible .room-box{stroke:#fff1b8;stroke-width:3;stroke-dasharray:3 3}.exit-port:focus-visible .port-dot{stroke:#fff;stroke-width:3}
  nav{display:flex;gap:6px;align-items:center;padding:6px 10px}nav span{margin-left:auto;color:#a1b294;font-size:10px}
  .map-canvas{position:relative;min-height:0;flex:1;background:radial-gradient(#71866a30 1px,transparent 1px);background-size:24px 24px}
  svg{width:100%;height:100%;display:block;touch-action:none;user-select:none;cursor:grab}svg:active{cursor:grabbing}.north{position:absolute;right:12px;top:10px;pointer-events:none;color:#b5c39b}
  .route{stroke-linejoin:round;stroke-linecap:round;fill:none;stroke:#62795c;stroke-width:1.6;opacity:.12}.route.highlight{stroke-width:2;opacity:1;pointer-events:none}.route-hit{fill:none;stroke:transparent;stroke-width:18;cursor:pointer;vector-effect:non-scaling-stroke}.exit-port{cursor:pointer}.port-hit{fill:transparent}.port-dot{stroke:#101b16;stroke-width:1.5}.muted{opacity:.15}.room-node.destination .room-box{stroke:#dfd5a2;stroke-width:2.5;fill:#283729}
  .exit-stub path{fill:none;stroke:#c2aa70;stroke-dasharray:4 4;stroke-width:2}.exit-label{font:10px ui-monospace,monospace;fill:#d9c58e;paint-order:stroke;stroke:#101b16;stroke-width:3px;pointer-events:none}
  .room-node{cursor:pointer}.room-box{fill:#1b2b21;stroke:#899975;stroke-width:1.5}.room-node.selected .room-box{stroke:#edc183;stroke-width:2.5}.room-node.current .room-box{fill:#34412a;stroke:#f0d185;stroke-width:2.5}
  .room-label{font:11px ui-monospace,monospace;fill:#dce4cb;pointer-events:none}.room-id{font:8px ui-monospace,monospace;fill:#93a180;pointer-events:none}.you-dot{fill:#ffe29a}.location-halo{fill:none;stroke:#ffe29a;stroke-width:3;animation:location-pulse 1.8s ease-in-out infinite;pointer-events:none}
  @keyframes location-pulse{0%,100%{opacity:1}50%{opacity:.15}}@media(prefers-reduced-motion:reduce){.location-halo{animation:none}}
  .map-details{border-top:1px solid #47503e;padding:8px 12px;max-height:280px;overflow:auto}.map-details strong{color:#edc183}.map-details p{margin:5px 0 0;font-size:10px;line-height:1.5}.map-legend{font-size:9px;line-height:1.4;color:#9eaf91;margin:0;padding:4px 12px 8px}
  .exit-choices{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.exit-choices button{border-color:var(--exit-color,#63714f);color:var(--exit-color,#dbe4c9);min-width:44px}.exit-choices .chosen{background:#3c4430;box-shadow:inset 0 0 0 1px var(--exit-color)}.outcomes{margin:4px 0 0;padding:0;list-style:none}.outcomes li{display:flex;align-items:center;gap:8px;font-size:10px;line-height:1.4;margin-top:3px}.outcomes button{flex:none;max-width:48%;text-align:left;min-height:36px;font-size:10px;padding:5px 8px}.outcomes span{color:#acba9d}.selected-command{color:#edc183}
  @media(max-width:500px){nav{gap:4px;padding:4px 6px}button{padding:6px 9px}nav span{font-size:9px}.map-details{max-height:260px}}
</style>
