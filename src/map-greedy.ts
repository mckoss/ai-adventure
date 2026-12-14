import { caveEdges, roomIds, type CaveEdge, type Direction } from './cave-graph';
export type Point={x:number;y:number};
export const NODE_RADIUS=48;
const key=(p:Point)=>`${p.x},${p.y}`;
const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

/** Deterministic grid optimization: directional spring cost plus compactness.
 * Occupied cells are never shared. Fixed coordinates keep exploration stable. */
export function greedyLayout():Record<number,Point> {
  const cells:Record<number,Point>={}, occupied=new Set<string>();
  const adjacent=new Map(roomIds.map(id=>[id,caveEdges.filter(e=>e.from!==e.to && (e.from===id || e.to===id))]));
  const nearby=(p:Point,r=2)=>{
    const result:Point[]=[];
    for(let y=-r;y<=r;y++) for(let x=-r;x<=r;x++) result.push({x:p.x+x,y:p.y+y});
    return result.sort((a,b)=>distance(a,p)-distance(b,p) || a.y-b.y || a.x-b.x);
  };
  // Anchor the small surface area to its unambiguous N/E/S/W geography.
  // This prevents the much denser underground maze from pulling the valley north.
  const surface:Record<number,Point>={1:{x:0,y:0},2:{x:-1,y:0},3:{x:1,y:0},4:{x:0,y:1},5:{x:0,y:-1},6:{x:-1,y:-1},7:{x:0,y:2},8:{x:0,y:3}};
  const queue=Object.keys(surface).map(Number);
  for(const id of queue){cells[id]=surface[id];occupied.add(key(cells[id]));}
  const place=(id:number,desired:Point)=>{
    let radius=1, candidate:Point|undefined;
    while(!candidate) candidate=nearby(desired,radius++).find(p=>!occupied.has(key(p)));
    cells[id]=candidate;occupied.add(key(candidate));queue.push(id);
  };
  for(let i=0;i<queue.length;i++) for(const edge of adjacent.get(queue[i])!) {
    const forward=edge.from===queue[i], other=forward?edge.to:edge.from;
    if(cells[other]) continue;
    const p=cells[queue[i]],sign=forward?1:-1;
    place(other,{x:p.x+edge.direction.dx*sign,y:p.y+edge.direction.dy*sign});
  }
  for(const id of roomIds) if(!cells[id]) place(id,{x:0,y:Math.ceil(Math.sqrt(id))});
  const cost=(id:number,p:Point)=>{
    let total=.035*(p.x*p.x+p.y*p.y);
    for(const edge of adjacent.get(id)!) {
      const forward=edge.from===id,other=cells[forward?edge.to:edge.from],sign=forward?1:-1;
      const dx=(other.x-p.x)*sign,dy=(other.y-p.y)*sign;
      const d=edge.direction;
      total+=((dx-d.dx)**2+(dy-d.dy)**2)*(edge.direction.label==='Other'?.2:1);
      if(!edge.special) total+=3*(Math.max(0,-dx*d.dx)+Math.max(0,-dy*d.dy));
    }
    return total;
  };
  for(let pass=0;pass<16;pass++) {
    let changed=false;
    for(const id of pass%2 ? [...roomIds].reverse() : roomIds) {
      if(surface[id]) continue;
      const old=cells[id]; occupied.delete(key(old));
      let best=old,bestCost=cost(id,old);
      for(const candidate of nearby(old)) if(!occupied.has(key(candidate))) {
        const value=cost(id,candidate);
        if(value<bestCost-.001) {best=candidate;bestCost=value;}
      }
      cells[id]=best;occupied.add(key(best));changed ||= best!==old;
    }
    if(!changed) break;
  }
  return Object.fromEntries(roomIds.map(id=>[id,{x:cells[id].x*192,y:cells[id].y*144}]));
}
