import { expect, it } from 'vitest';
import { caveEdges, roomIds, explore, restoreExploration, visibleMap, preferredEdge, routeLabel } from '../src/cave-graph';
import { positions, port, routeEdge, routedEdge, layoutReport, NODE_RADIUS } from '../src/cave-layout';
import { mapExits, mapRoutes, exitView, mapCommandLabel, commandName } from '../src/map-exits';
import { exitPort, routeTerminals, ROUTE_STEP, ESCAPE_RADIUS, compactPoints } from '../src/map-routing';
import { mapRoomLabel, mapLabelLines } from '../src/map-labels';
import { createGame, step, OBJECT as O } from '../src/engine';

it('includes every room and conditional/special destinations without message nodes',()=>{
  expect(roomIds).toHaveLength(140);
  expect(caveEdges.every(e=>roomIds.includes(e.from)&&roomIds.includes(e.to))).toBe(true);
  expect(caveEdges.filter(e=>e.from===14 && e.motions.includes(30)).map(e=>e.to)).toEqual(expect.arrayContaining([15,20]));
  expect(caveEdges.some(e=>e.from===99 && e.to===100)).toBe(true);
  expect(caveEdges.some(e=>e.from===117 && e.to===122)).toBe(true);
});
it('records actual moves, forced passages and blocks without inferring reverse travel',()=>{
  let game=step(createGame(),'YES').state;
  let exploration=restoreExploration(undefined,game);
  const move=step(game,'EAST');
  expect(move.movements).toEqual([{from:1,to:3,motion:43}]);
  exploration=explore(exploration,move.movements,move.state);
  const view=visibleMap(exploration,false,3);
  expect(view.nodes).toEqual([1,3]);
  expect(view.edges.every(e=>e.from===1 && e.to===3)).toBe(true);
  expect(view.stubs.some(s=>s.from===3)).toBe(true);
  expect(view.stubs.every(s=>!('to' in s))).toBe(true);
  game.location=8;
  const blocked=step(game,'DOWN');expect(blocked.movements).toEqual([]);
  game.location=14;game.place[O.LAMP]=-1;game.prop[O.LAMP]=1;
  const down=step(game,'DOWN');expect(down.movements[0]).toMatchObject({from:14,to:15});
  game.location=31;
  const forced=step(game,'LOOK');expect(forced.movements.some(m=>m.from===31 && m.motion===1)).toBe(true);
});
it('round-trips exploration, migrates old saves conservatively and rejects invalid metadata',()=>{
  const game=step(createGame(),'YES').state;game.visits[3]=1;
  expect(restoreExploration(undefined,game)).toEqual({version:1,visited:[1,3],traveled:[]});
  const saved=explore(restoreExploration(undefined,game),[{from:1,to:3,motion:43}],game);
  expect(restoreExploration(JSON.parse(JSON.stringify(saved)),game)).toEqual(saved);
  expect(restoreExploration({version:1,visited:[999,'bad'],traveled:['999:3:43']},game)).toEqual({version:1,visited:[1],traveled:[]});
});
it('places nonoverlapping rooms and routes edges outside node interiors with correct endpoint bearings',()=>{
  expect(new Set(Object.values(positions).map(p=>`${p.x},${p.y}`)).size).toBe(140);
  for(const edge of mapRoutes) {
    const exit=mapExits.find(e=>e.key===edge.exit)!;
    const path=routeEdge(edge),points=[...path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:+m[1],y:+m[2]}));
    expect(points[0]).toEqual(exitPort(positions,exit));
    expect(points.at(-1)).toEqual(exitPort(positions,exit,edge.to,true));
    const first=points[0],second=points[1],last=points.at(-1)!,before=points.at(-2)!;
    expect(Math.sign(second.x-first.x)).toBe(edge.direction.dx);
    expect(Math.sign(second.y-first.y)).toBe(edge.direction.dy);
    const target=routeTerminals(edge)[1];
    expect(Math.sign(last.x-before.x)).toBe(-target.direction.x || 0);
    expect(Math.sign(last.y-before.y)).toBe(-target.direction.y || 0);
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      // Sample every lattice step, including diagonal endpoint leads.
      const count=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))/12;
      for(let j=1;j<count;j++) {
        const x=a.x+(b.x-a.x)*j/count,y=a.y+(b.y-a.y)*j/count;
        expect(Object.values(positions).some(p=>Math.hypot(p.x-x,p.y-y)<NODE_RADIUS-1e-6)).toBe(false);
      }
    }
  }
},20000);

it('uses unique wrapped labels and prefers compass routes without losing saved synonym travel',()=>{
  expect(new Set(roomIds.map(id=>mapRoomLabel(id))).size).toBe(roomIds.length);
  for(const id of roomIds){
    expect(mapRoomLabel(id)).toBe(mapRoomLabel(id,true));
    expect(mapLabelLines(mapRoomLabel(id)).length).toBeLessThanOrEqual(2);
  }
  expect(mapRoomLabel(14)).toBe('Pit Top');
  expect(mapRoomLabel(20)).toBe('Pit Bottom');
  expect(mapLabelLines('Pit Top 2')).toEqual(['Pit','Top 2']);
  const synonym=caveEdges.find(e=>e.from===1 && e.to===2 && e.direction.label==='Up')!;
  expect(preferredEdge(synonym).direction.label).toBe('W');
  expect(routeLabel(synonym)).toBe('');
  const view=visibleMap({version:1,visited:[1,2],traveled:[synonym.key]},false,2);
  expect(view.edges).toHaveLength(1);
  expect(view.edges[0].direction.label).toBe('W');
  expect(view.stubs.some(s=>s.from===1 && s.direction.label==='Up')).toBe(false);
});

it('groups King exits by command and excludes impossible repeated-condition fallthrough',()=>{
  const north=mapExits.find(e=>e.from===19&&e.motion===45)!;
  expect(north.outcomes.map(o=>o.to)).toEqual([28,19]);
  expect(north.outcomes[1].via).toEqual([32]);
  expect(north.aliases).toContain(36);
  expect(mapExits.filter(e=>e.from===19).map(e=>e.command)).toEqual(['East','West','North','South','Southwest','Secret']);
  const empty={version:1 as const,visited:[19],traveled:[]};
  const view=exitView(empty,false,19);
  expect(view.nodes).toEqual([19]);expect(view.routes).toHaveLength(0);
  expect(view.exits.every(e=>e.known.length===0)).toBe(true);
});
it('does not merge distinct exit command tracks',()=>{
  const tracks=mapRoutes.map(r=>({route:r,points:[...routeEdge(r).matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:+m[1],y:+m[2]}))}));
  for(let i=0;i<tracks.length;i++)for(let j=i+1;j<tracks.length;j++)if(tracks[i].route.from===tracks[j].route.from && tracks[i].route.exit!==tracks[j].route.exit){
    const a=tracks[i].points,b=tracks[j].points;
    for(let ai=1;ai<a.length;ai++)for(let bi=1;bi<b.length;bi++){
      const p=a[ai-1],q=a[ai],u=b[bi-1],v=b[bi];
      if(p.x===q.x && u.x===v.x && p.x===u.x)expect(Math.min(Math.max(p.y,q.y),Math.max(u.y,v.y))-Math.max(Math.min(p.y,q.y),Math.min(u.y,v.y))).toBeLessThanOrEqual(1e-6);
      if(p.y===q.y && u.y===v.y && p.y===u.y)expect(Math.min(Math.max(p.x,q.x),Math.max(u.x,v.x))-Math.max(Math.min(p.x,q.x),Math.min(u.x,v.x))).toBeLessThanOrEqual(1e-6);
    }
  }
});

it('ships accurate routed-length metrics and room clearance',()=>{
  expect(layoutReport.routing.spacing).toBe(ROUTE_STEP);
  let sum=0;
  for(const route of mapRoutes){
    const stored=routedEdge(route),points=stored.points;
    const length=points.slice(1).reduce((total,p,i)=>total+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
    expect(length).toBeCloseTo(stored.length,6);sum+=length**2;
  }
  expect(sum).toBeCloseTo(layoutReport.routing.metrics.sumSquaredLengths,3);
  for(let i=0;i<roomIds.length;i++)for(let j=i+1;j<roomIds.length;j++){
    const a=positions[roomIds[i]],b=positions[roomIds[j]];
    expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeGreaterThanOrEqual(144);
  }
});

it('requires every forced-travel leg before revealing an outcome',()=>{
  const north=mapExits.find(e=>e.from===19&&e.motion===45)!;
  const first=caveEdges.find(e=>e.from===19&&e.to===32&&e.motions.includes(45))!;
  const back=caveEdges.find(e=>e.from===32&&e.to===19&&e.motions.includes(1))!;
  const partial={version:1 as const,visited:[19,32],traveled:[first.key]};
  expect(exitView(partial,false,19).exits.find(e=>e.exit.key===north.key)!.known).toHaveLength(0);
  partial.traveled.push(back.key);
  expect(exitView(partial,false,19).exits.find(e=>e.exit.key===north.key)!.known.map(o=>o.to)).toEqual([19]);
});

it('gives every distinct room command its own selectable port',()=>{
  for(const id of roomIds){
    const exits=mapExits.filter(e=>e.from===id);
    const ports=exits.map(e=>{const p=port(e);return `${p.x},${p.y}`;});
    expect(new Set(ports).size,`room ${id}`).toBe(exits.length);
  }
});


it('shares reciprocal connectors at their real command ports without duplicate channel tracks',()=>{
  const segments=new Map<string,string>();
  const seen=new Set<string>();
  for(const route of mapRoutes){
    const stored=routedEdge(route);
    if(stored.reciprocal){
      const partner=routedEdge(mapRoutes.find(r=>r.key===stored.reciprocal)!);
      expect(partner.connection).toBe(stored.connection);
      expect(partner.points).toEqual([...stored.points].reverse());
    }
    expect(stored.monotone).toBe(true);
    const target=positions[route.to],source=positions[route.from];
    expect(stored.channels.length).toBeGreaterThanOrEqual(2);
    expect(stored.sourceEscape.at(-1)).toEqual(stored.channels[0]);
    expect(stored.targetEscape[0]).toEqual(stored.channels.at(-1));
    for(const [escape,center] of [[stored.sourceEscape,source],[stored.targetEscape,target]] as const)
      for(const p of escape)expect(Math.hypot(p.x-center.x,p.y-center.y)).toBeLessThanOrEqual(ESCAPE_RADIUS+1e-6);
    for(let i=1;i<stored.channels.length;i++)for(const axis of ['x','y'] as const)
      expect(Math.abs(stored.channels[i][axis]-target[axis])).toBeLessThanOrEqual(Math.abs(stored.channels[i-1][axis]-target[axis]));
    if(seen.has(stored.connection))continue;
    seen.add(stored.connection);
    expect(stored.points).toEqual(compactPoints(stored.points));
    const core=stored.channels,start=core[0],end=core.at(-1)!;
    for(let i=1;i<core.length;i++){
      const a=core[i-1],b=core[i];
      expect(a.x===b.x || a.y===b.y).toBe(true);
      for(const value of [a.x,a.y,b.x,b.y])expect(value%ROUTE_STEP || 0).toBe(0);
      if(stored.monotone){
        expect((b.x-a.x)*(end.x-start.x)).toBeGreaterThanOrEqual(0);
        expect((b.y-a.y)*(end.y-start.y)).toBeGreaterThanOrEqual(0);
        if(end.x===start.x)expect(b.x).toBe(a.x);
        if(end.y===start.y)expect(b.y).toBe(a.y);
      }
      const count=(Math.abs(b.x-a.x)+Math.abs(b.y-a.y))/ROUTE_STEP;
      for(let j=0;j<count;j++){
        const p={x:a.x+(b.x-a.x)*j/count,y:a.y+(b.y-a.y)*j/count};
        const q={x:a.x+(b.x-a.x)*(j+1)/count,y:a.y+(b.y-a.y)*(j+1)/count};
        const ends=[`${p.x},${p.y}`,`${q.x},${q.y}`].sort().join(':');
        expect(segments.get(ends),`${stored.connection} overlaps ${segments.get(ends)}`).toBeUndefined();
        segments.set(ends,stored.connection);
      }
    }
    for(let i=2;i<stored.points.length;i++){
      const a=stored.points[i-2],b=stored.points[i-1],c=stored.points[i];
      const cross=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
      const dot=(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y);
      expect(Math.abs(cross)<1e-7 && dot<0,`${route.key} doubles back`).toBe(false);
    }
  }
  expect(seen.size).toBe(layoutReport.routing.metrics.connections);
});

it('uses a clean channel for King west and retains the required north-going return loop',()=>{
  const west=routedEdge(mapRoutes.find(r=>r.from===19&&r.exit==='19/44'&&r.to===30)!);
  expect(west.monotone).toBe(true);
  expect(west.channels.length).toBeLessThanOrEqual(4);
  const east=routedEdge(mapRoutes.find(r=>r.exit==='19/43'&&r.to===15)!);
  expect(east.monotone).toBe(true);
  expect(east.channels.length).toBeLessThanOrEqual(4);
  for(const [from,to] of [[1,5],[5,6],[6,1]]){
    const route=mapRoutes.find(r=>r.from===from&&r.to===to&&r.exit===`${from}/45`)!;
    const points=routedEdge(route).points;
    expect(points[1].x).toBe(points[0].x);
    expect(points[1].y).toBeLessThan(points[0].y);
  }
});


it('masks unused secret commands, remembers attempts, and migrates learned travel from old saves',()=>{
  const game=step(createGame(),'YES').state;
  const xyzzy=mapExits.find(e=>e.key==='3/62')!,plugh=mapExits.find(e=>e.key==='3/65')!,plover=mapExits.find(e=>e.motion===71)!;
  const unseen={version:1 as const,visited:[1,3,11,33,100],traveled:[]};
  for(const exit of [xyzzy,plugh,plover]){
    expect(mapCommandLabel(exit,unseen,false)).toBe('<secret word>');
    expect(mapCommandLabel(exit,unseen,true)).toBe(exit.command);
  }
  const attempted=explore(unseen,[],game,'say xyzzy');
  expect(mapCommandLabel(xyzzy,attempted,false)).toBe('XYZZY');
  expect(mapCommandLabel(plugh,attempted,false)).toBe('<secret word>');
  expect(restoreExploration(JSON.parse(JSON.stringify(attempted)),game).usedSecretWords).toEqual([62]);
  const edge=caveEdges.find(e=>e.from===3 && e.to===11 && e.motions.includes(62))!;
  expect(mapCommandLabel(xyzzy,{...unseen,traveled:[edge.key]},false)).toBe('XYZZY');
  expect(restoreExploration({...unseen,usedSecretWords:[62,62,999,'65',null]},game).usedSecretWords).toEqual([62]);
  expect(commandName(5)).toBe('Downstream');expect(commandName(30)).toBe('Down');
});
