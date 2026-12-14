import { expect, it } from 'vitest';
import { caveEdges, roomIds, explore, restoreExploration, visibleMap, preferredEdge, routeLabel } from '../src/cave-graph';
import { positions, port, routeEdge, NODE_RADIUS } from '../src/cave-layout';
import { mapRoomLabel } from '../src/map-labels';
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
  for(const edge of caveEdges) {
    const path=routeEdge(edge),points=[...path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:+m[1],y:+m[2]}));
    expect(points[0]).toEqual(port(edge.from,edge.direction));
    expect(points.at(-1)).toEqual(port(edge.to,edge.direction,true));
    const first=points[0],second=points[1],last=points.at(-1)!,before=points.at(-2)!;
    expect(Math.sign(second.x-first.x)).toBe(edge.direction.dx);
    expect(Math.sign(second.y-first.y)).toBe(edge.direction.dy);
    expect(Math.sign(last.x-before.x)).toBe(edge.direction.dx);
    expect(Math.sign(last.y-before.y)).toBe(edge.direction.dy);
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

it('uses one-word labels and prefers compass routes without losing saved synonym travel',()=>{
  for(const id of roomIds) expect(mapRoomLabel(id)).toMatch(/^[A-Za-z0-9]+$/);
  const synonym=caveEdges.find(e=>e.from===1 && e.to===2 && e.direction.label==='Up')!;
  expect(preferredEdge(synonym).direction.label).toBe('W');
  expect(routeLabel(synonym)).toBe('');
  const view=visibleMap({version:1,visited:[1,2],traveled:[synonym.key]},false,2);
  expect(view.edges).toHaveLength(1);
  expect(view.edges[0].direction.label).toBe('W');
  expect(view.stubs.some(s=>s.from===1 && s.direction.label==='Up')).toBe(false);
});
