<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Exploration } from './cave-graph';
  import { exitView, mapExits, mapRoutes, conditionText, mapCommandLabel, type Outcome } from './map-exits';
  import { positions, port, routeEdge, routedEdge, stubPath, stubEnd, NODE_RADIUS } from './cave-layout';
  import { mapRoomLabel, mapLabelLines } from './map-labels';
  import { roomTitle } from './room-titles';
  export let exploration:Exploration;
  export let location:number;
  export let debug=false;
  export let onclose:()=>void;
  let dialog:HTMLDialogElement;
  let svg:SVGSVGElement;
  let details:HTMLElement;
  let width=800,height=600,scale=1,tx=0,ty=0;
  let selected=location;
  let selectedExit:string|null=null;
  let selectedOutcome:number|null=null;
  let dragged=false;
  let pressedRoom:number|undefined;
  let pressedExit:string|undefined;
  let pressedOutcome:number|undefined;
  const pointers=new Map<number,{x:number;y:number}>();
  $: commandLabels=new Map(mapExits.map(exit=>[exit.key,mapCommandLabel(exit,exploration,debug)]));
  $: view=exitView(exploration,debug,location);
  // Exploration is independent of debug visibility and the selected room/exit.
  $: traveledConnections=new Set(exitView(exploration,false,location).routes.map(route=>routedEdge(route).connection));
  $: exits=view.exits.filter(e=>e.exit.from===selected);
  $: selectedData=exits.find(e=>e.exit.key===selectedExit);
  $: active=view.routes.filter(r=>r.from===selected && (!selectedExit || r.exit===selectedExit) && (selectedOutcome===null || r.to===selectedOutcome));
  $: activeConnections=new Set(active.map(r=>routedEdge(r).connection));
  $: visibleRouteKeys=new Set(view.routes.map(r=>r.key));
  $: contextRoutes=[...new Map(view.routes.filter(r=>!activeConnections.has(routedEdge(r).connection)).map(r=>[routedEdge(r).connection,r])).values()].sort((a,b)=>Number(traveledConnections.has(routedEdge(a).connection))-Number(traveledConnections.has(routedEdge(b).connection)));
  const hasReturn=(route:Parameters<typeof routedEdge>[0])=>visibleRouteKeys.has(routedEdge(route).reciprocal??'');
  const routesByKey=new Map(mapRoutes.map(route=>[route.key,route]));
  const conditionalConnection=(route:Parameters<typeof routedEdge>[0])=>route.conditional || hasReturn(route) && routesByKey.get(routedEdge(route).reciprocal!)?.conditional;
  $: selectedRoute=view.routes.find(r=>r.exit===selectedExit && r.to===selectedOutcome);
  $: returnRoute=selectedRoute && hasReturn(selectedRoute) ? routesByKey.get(routedEdge(selectedRoute).reciprocal!) : undefined;
  const exitsByKey=new Map(mapExits.map(exit=>[exit.key,exit]));
  const destinationName=(id:number)=>`${mapRoomLabel(id,debug)} #${id}`;
  function exitDestinations(item:typeof view.exits[number]){
    const names=[...new Set(item.known.map(o=>o.to))].map(id=>id===item.exit.from?'Returns here':destinationName(id));
    if(item.unexplored)names.push('Unexplored');
    return names.join(' · ');
  }
  function routeConditions(route:typeof mapRoutes[number]){
    const known=view.exits.find(e=>e.exit.key===route.exit)?.known.filter(o=>o.to===route.to)??[];
    return [...new Set(known.map(o=>[conditionText(o.guards),o.note].filter(Boolean).join(' · ')))].join(' OR ');
  }
  $: destinations=new Set(active.map(r=>r.to));
  $: outcomeRows=groupOutcomes(selectedData?.known??[]);
  const colors=['#865311','#286456','#355d82','#75476f','#9b4230','#576223','#873e59','#32676c'];
  // Measure the rendered font so short names can grow without stretching letters
  // or changing the uniform node diameter. Refit after web fonts become available.
  function fitLabel(node:SVGTextElement, options:{text:string;scale:number}) {
    let disposed=false;
    const fit=()=>{
      if(disposed)return;
      node.style.fontSize='28px';
      // Re-measure after scaling: SVG glyph metrics can be rounded differently
      // by browser/platform and do not always scale linearly at overview zoom.
      for(let attempt=0;attempt<6;attempt++){
        const box=node.getBBox(),width=box.width;
        const corner=Math.hypot(Math.max(Math.abs(box.x),Math.abs(box.x+box.width)),Math.max(Math.abs(box.y),Math.abs(box.y+box.height)));
        if(width<=0 || corner<=0)break;
        const ratio=Math.min(1,(NODE_RADIUS*2-18)/width,(NODE_RADIUS-8)/corner);
        if(ratio>=1)break;
        node.style.fontSize=parseFloat(node.style.fontSize)*ratio*.98+'px';
      }
    };
    fit();void document.fonts.ready.then(fit);
    return {update(){queueMicrotask(fit);},destroy(){disposed=true;}};
  }
  function color(key:string){return colors[Math.max(0,exits.findIndex(e=>e.exit.key===key))%colors.length];}
  function groupOutcomes(outcomes:Outcome[]){
    const groups=new Map<string,{to:number;message?:number;conditions:string[];notes:string[]}>();
    for(const o of outcomes){const key=`${o.to}:${o.message??''}`,row=groups.get(key)??{to:o.to,message:o.message,conditions:[],notes:[]};const condition=conditionText(o.guards);if(!row.conditions.includes(condition))row.conditions.push(condition);if(o.note && !row.notes.includes(o.note))row.notes.push(o.note);groups.set(key,row);}
    return [...groups.values()];
  }
  function chooseRoom(id:number){selected=id;selectedExit=null;selectedOutcome=null;if(details)details.scrollTop=0;}
  async function chooseExit(key:string,to:number|null=null){selected=exitsByKey.get(key)!.from;selectedExit=key;selectedOutcome=to;await tick();if(details)details.scrollTop=0;fitExit();}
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
      <defs><marker id="map-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#715536" /></marker></defs>
      <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
        {#each contextRoutes as route (route.key)}
          <g data-exit={route.exit} data-to={route.to} data-trace={route.key} role="button" tabindex="0" aria-label={'Trace '+commandLabels.get(route.exit)+' from '+destinationName(route.from)+' to '+destinationName(route.to)} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void chooseExit(route.exit,route.to);}}}>
            <path class="route-hit" d={routeEdge(route)} />
            <path class="route context-route" class:traveled={traveledConnections.has(routedEdge(route).connection)} class:conditional={conditionalConnection(route)} d={routeEdge(route)} marker-end={hasReturn(route)?undefined:"url(#map-arrow)"} data-route={route.key} />
          </g>
        {/each}
        {#each active as route (route.key)}
          <g data-exit={route.exit} data-to={route.to} data-trace={route.key} role="button" tabindex="0" aria-label={'Trace '+commandLabels.get(route.exit)+' exit to '+label(route.to)} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void chooseExit(route.exit,route.to);}}}>
            <path class="route-hit" d={routeEdge(route)} />
            <path class="route highlight" class:traveled={traveledConnections.has(routedEdge(route).connection)} class:conditional={route.conditional} style:stroke={color(route.exit)} d={routeEdge(route)} marker-end={hasReturn(route)?undefined:"url(#map-arrow)"} data-route={route.key} data-from={route.from} data-to={route.to} />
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
            <text class="room-label" aria-label={mapRoomLabel(id,debug)} use:fitLabel={{text:mapRoomLabel(id,debug),scale}} text-anchor="middle" dominant-baseline="central">
              {#each mapLabelLines(mapRoomLabel(id,debug)) as line,i}
                <tspan x="0" y={mapLabelLines(mapRoomLabel(id,debug)).length===1?'0':(i===0?'-.55em':'.55em')}>{line}</tspan>
              {/each}
            </text>
            {#if debug}<text class="room-id" text-anchor="middle" x="0" y={-NODE_RADIUS+18}>{id}</text>{/if}
            {#if id===location}<circle cx="0" cy={NODE_RADIUS-13} r="3" class="you-dot" />{/if}
          </g>
        {/each}
        {#each exits as item (item.exit.key)}
          {@const p=port(item.exit)}
          <g class="exit-port" class:muted={!!selectedExit && selectedExit!==item.exit.key} data-exit={item.exit.key} role="button" tabindex="0" aria-label={'Select '+commandLabels.get(item.exit.key)+' exit'} aria-pressed={selectedExit===item.exit.key} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void chooseExit(item.exit.key);}}}>
            <title>{commandLabels.get(item.exit.key)}</title>
            <circle class="port-hit" cx={p.x} cy={p.y} r="13" />
            <circle class="port-dot" cx={p.x} cy={p.y} r="5" style:fill={color(item.exit.key)} />
          </g>
        {/each}
      </g>
    </svg>
    <span class="north" aria-label="North is up" title="North is up">↑</span>
  </div>
  <section class="map-details" bind:this={details} aria-live="polite" aria-label="Selected room">
    <strong>{selectedRoute?destinationName(selectedRoute.from)+' → '+destinationName(selectedRoute.to):label(selected)+' #'+selected}{!selectedRoute && selected===location?' · You are here':''}</strong>
    {#if selectedRoute}
      <section class="trace-details" aria-label="Selected route">
        <p class="route-directionality"><strong>{returnRoute?'Bidirectional':debug?'One-way':'One-way in explored map'}</strong></p>
        <p><strong>Command:</strong> {commandLabels.get(selectedRoute.exit)} · #{selectedRoute.from} → #{selectedRoute.to}</p>
        <p><strong>Conditions:</strong> {routeConditions(selectedRoute)}</p>
        {#if returnRoute}
          <p><strong>Return command:</strong> {commandLabels.get(returnRoute.exit)} · #{returnRoute.from} → #{returnRoute.to}</p>
          <p><strong>Return conditions:</strong> {routeConditions(returnRoute)}</p>
        {/if}
      </section>
    {/if}
    <div class="exit-choices" aria-label="Room exits">
      {#each exits as item}
        <button class:chosen={selectedExit===item.exit.key} style:--exit-color={color(item.exit.key)} aria-label={'Select '+commandLabels.get(item.exit.key)+' exit'} aria-pressed={selectedExit===item.exit.key} onclick={()=>chooseExit(item.exit.key)} title={commandLabels.get(item.exit.key)}>
          <strong>{commandLabels.get(item.exit.key)}</strong><span class="exit-destinations">{exitDestinations(item)}</span>
        </button>
      {/each}
      {#if selectedExit}<button onclick={()=>{selectedExit=null;selectedOutcome=null;}}>All exits</button>{/if}
    </div>
    {#if selectedData}
      <p class="selected-command"><strong>{commandLabels.get(selectedData.exit.key)}</strong>{selectedData.exit.outcomes.length>1?' · Conditional outcomes':''}</p>
      <ul class="outcomes">
        {#each outcomeRows as outcome}
          <li><button onclick={()=>chooseExit(selectedData!.exit.key,outcome.to)} aria-label={'Trace '+(outcome.to===selected?'blocked outcome':label(outcome.to))}>{outcome.to===selected?'Blocked / returns here':destinationName(outcome.to)}</button><span>{outcome.conditions.join(' OR ')}{outcome.notes.length?' · '+outcome.notes.join(' '):''}</span></li>
        {/each}
        {#if selectedData.unexplored}<li>Untraveled outcome — destination hidden.</li>{/if}
      </ul>
    {:else}<p>Choose an exit or a line to inspect its command, directionality, and conditions.</p>{/if}
  </section>
  <p class="map-legend">Pulsing ring: you · Dark tracks: traveled · Colored tracks: selected room’s exits · Arrow: one-way · No arrow: reciprocal · Dotted routes: conditional · Dashed stubs: unexplored · Crossings are not junctions.</p>
</dialog>

<style>
  .cave-map{position:fixed;inset:8px;width:calc(100vw - 16px);height:calc(100dvh - 16px);max-width:1400px;max-height:none;margin:auto;padding:0;border:1px solid #96784e;border-radius:10px;background:radial-gradient(ellipse at 35% 20%,#f5e9ce80,transparent 65%),#e8d6ae;box-shadow:0 12px 70px #0008,inset 0 0 45px #8c5c2520;color:#493824;font:12px ui-monospace,monospace;overflow:hidden}
  .cave-map[open]{display:flex;flex-direction:column}.cave-map::backdrop{background:#000b}
  header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #b69b70;gap:10px}h2{font:600 20px Georgia,serif;letter-spacing:.03em;margin:0 0 3px;color:#67451f}header span{font-size:10px;color:#705d40}
  button{background:#f1e2c4;color:#493824;border:1px solid #a78958;border-radius:4px;min-height:44px;padding:7px 12px;font:inherit;cursor:pointer}button:hover{background:#f7ebd2}button:focus-visible{outline:2px solid #67451f;outline-offset:3px}.room-node,.exit-port,[data-exit]{outline:none}.room-node:focus-visible .room-box{stroke:#513617;stroke-width:3;stroke-dasharray:3 3}.exit-port:focus-visible .port-dot{stroke:#513617;stroke-width:3}
  nav{display:flex;gap:6px;align-items:center;padding:6px 10px}nav span{margin-left:auto;color:#705d40;font-size:10px}
  .map-canvas{position:relative;min-height:0;flex:1;background:radial-gradient(ellipse at center,transparent 50%,#956b2e18),repeating-linear-gradient(0deg,#84663f06 0px,#84663f06 1px,transparent 1px,transparent 4px);box-shadow:inset 0 0 30px #8c5c2515}
  svg{width:100%;height:100%;display:block;touch-action:none;user-select:none;cursor:grab}svg:active{cursor:grabbing}.north{position:absolute;right:12px;top:10px;pointer-events:none;color:#67451f}
  .route{stroke-linejoin:round;stroke-linecap:round;fill:none;stroke:#806743;stroke-width:1.6;opacity:.12}.route.conditional{stroke-dasharray:0 6}.route.traveled{stroke:#73502c;stroke-width:2.4;opacity:.9}.route.context-route{pointer-events:none}.route.highlight{stroke-width:2;opacity:1;pointer-events:none}.route-hit{fill:none;stroke:transparent;stroke-width:18;cursor:pointer;vector-effect:non-scaling-stroke}.exit-port{cursor:pointer}.port-hit{fill:transparent}.port-dot{stroke:#e8d6ae;stroke-width:1.5}.muted{opacity:.15}.room-node.destination .room-box{stroke:#826137;stroke-width:2.5;fill:#e8cd98}
  .exit-stub path{fill:none;stroke:#916a37;stroke-dasharray:4 4;stroke-width:2}.exit-label{font:10px ui-monospace,monospace;fill:#684622;paint-order:stroke;stroke:#e8d6ae;stroke-width:3px;pointer-events:none}
  .room-node{cursor:pointer}.room-box{fill:#f0e1c1;stroke:#a18457;stroke-width:1.5}.room-node.selected .room-box{stroke:#67451f;stroke-width:2.5}.room-node.current .room-box{fill:#e5c588;stroke:#795022;stroke-width:2.5}
  .room-label{font:500 28px ui-monospace,monospace;fill:#49331c;pointer-events:none}.room-id{font:8px ui-monospace,monospace;fill:#80643e;pointer-events:none}.you-dot{fill:#8a5424}.location-halo{fill:none;stroke:#8a5424;stroke-width:3;animation:location-pulse 1.8s ease-in-out infinite;pointer-events:none}
  @keyframes location-pulse{0%,100%{opacity:1}50%{opacity:.15}}@media(prefers-reduced-motion:reduce){.location-halo{animation:none}}
  .map-details{border-top:1px solid #b69b70;padding:8px 12px;max-height:280px;overflow:auto}.map-details strong{color:#67451f}.map-details p{margin:5px 0 0;font-size:10px;line-height:1.5}.map-legend{font-size:9px;line-height:1.4;color:#705d40;margin:0;padding:4px 12px 8px}
  .trace-details{border-bottom:1px solid #b69b70;padding-bottom:6px;margin-bottom:6px}.exit-destinations{display:block;font-size:10px;margin-top:3px;font-weight:400;overflow-wrap:anywhere}.exit-choices button{text-align:left;flex:1 1 130px}.exit-choices button strong{font-size:12px}
  .exit-choices{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.exit-choices button{border-color:var(--exit-color,#a78958);color:var(--exit-color,#493824);min-width:44px}.exit-choices .chosen{background:#e3c99b;box-shadow:inset 0 0 0 1px var(--exit-color)}.outcomes{margin:4px 0 0;padding:0;list-style:none}.outcomes li{display:flex;align-items:center;gap:8px;font-size:10px;line-height:1.4;margin-top:3px}.outcomes button{flex:none;max-width:48%;text-align:left;min-height:36px;font-size:10px;padding:5px 8px}.outcomes span{color:#655138}.selected-command{color:#67451f}
  @media(max-width:500px){nav{gap:4px;padding:4px 6px}button{padding:6px 9px}nav span{font-size:9px}.map-details{max-height:260px}}
</style>
