import { caveEdges, roomIds, type CaveEdge, type Direction } from './cave-graph';
export type Point={x:number;y:number};
export const NODE_RADIUS=48;
const key=(p:Point)=>`${p.x},${p.y}`;
const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

/** Deterministic grid optimization: directional spring cost plus compactness.
 * Occupied cells are never shared. Fixed coordinates keep exploration stable. */
export function layoutRooms():Record<number,Point> {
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
export const positions=layoutRooms();
export function port(id:number,direction:Direction,reverse=false):Point {
  const p=positions[id], sign=reverse?-1:1;
  const offset=['Up','Down'].includes(direction.label)?24:['Other','Auto'].includes(direction.label)?-24:0;
  const radius=offset ? Math.sqrt(NODE_RADIUS**2-offset**2) : NODE_RADIUS/Math.hypot(direction.dx,direction.dy);
  return {x:p.x+direction.dx*radius*sign+offset,y:p.y+direction.dy*radius*sign};
}
export const stubLength=(direction:Direction)=>direction.label==='Other'?80:['Up','Down'].includes(direction.label)?56:32;
export function stubPath(from:number,direction:Direction) {
  const p=port(from,direction);
  return `M${p.x},${p.y} l${direction.dx*stubLength(direction)},${direction.dy*stubLength(direction)}`;
}

// A* on a 24px lattice. Blocked cells include all room interiors; explicit
// endpoint leads enforce compass direction even when geography is contradictory.
const STEP=24;
const blocked=new Set<string>();
for(const p of Object.values(positions)) for(let x=-2;x<=2;x++) for(let y=-2;y<=2;y++) blocked.add(key({x:p.x/STEP+x,y:p.y/STEP+y}));
const xs=Object.values(positions).map(p=>p.x/STEP),ys=Object.values(positions).map(p=>p.y/STEP);
const bounds={left:Math.min(...xs)-10,right:Math.max(...xs)+10,top:Math.min(...ys)-10,bottom:Math.max(...ys)+10};
const usage=new Map<string,number>();
const cache=new Map<string,string>();
type Search={p:Point;g:number;f:number;previous?:Search;axis:number};
class Heap {
  values:Search[]=[];
  push(item:Search) {let i=this.values.length;this.values.push(item);while(i){const parent=(i-1)>>1;if(this.values[parent].f<=item.f)break;this.values[i]=this.values[parent];i=parent;}this.values[i]=item;}
  pop(){const first=this.values[0],last=this.values.pop()!;if(this.values.length){let i=0;while(i*2+1<this.values.length){let child=i*2+1;if(child+1<this.values.length && this.values[child+1].f<this.values[child].f)child++;if(this.values[child].f>=last.f)break;this.values[i]=this.values[child];i=child;}this.values[i]=last;}return first;}
}
export function routeEdge(edge:CaveEdge):string {
  const cached=cache.get(edge.key);if(cached)return cached;
  const a=port(edge.from,edge.direction),b=port(edge.to,edge.direction,true),d=edge.direction;
  // The straight lead starts exactly on the circle and ends on the routing grid.
  const lead=(id:number,reverse=false)=>{
    const center=positions[id],sign=reverse?-1:1;
    const offset=['Up','Down'].includes(d.label)?24:['Other','Auto'].includes(d.label)?-24:0;
    return {x:(center.x+offset)/STEP+d.dx*3*sign,y:center.y/STEP+d.dy*3*sign};
  };
  const start=lead(edge.from),end=lead(edge.to,true);
  const open=new Heap();open.push({p:start,g:0,f:distance(start,end),axis:-1});
  const seen=new Map<string,number>();let result:Search|undefined;
  let iterations=0;
  while(open.values.length && iterations++<60000) {
    const current=open.pop();
    if(current.p.x===end.x && current.p.y===end.y){result=current;break;}
    const ck=key(current.p)+':'+current.axis;
    if((seen.get(ck)??Infinity)<=current.g)continue;seen.set(ck,current.g);
    for(const [dx,dy,axis] of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]) {
      const p={x:current.p.x+dx,y:current.p.y+dy};
      if(p.x<bounds.left || p.x>bounds.right || p.y<bounds.top || p.y>bounds.bottom || blocked.has(key(p)))continue;
      const g=current.g+1;
      const cost=g+(current.axis>=0 && axis!==current.axis ? .35:0)+(usage.get(key(p))??0)*.08;
      if(cost>=(seen.get(key(p)+':'+axis)??Infinity))continue;
      open.push({p,g:cost,f:cost+distance(p,end),previous:current,axis});
    }
  }
  if(!result) throw new Error(`Cannot route cave edge ${edge.key}`);
  const points:Point[]=[];for(let current:Search|undefined=result;current;current=current.previous)points.push({x:current.p.x*STEP,y:current.p.y*STEP});points.reverse();
  for(const p of points)usage.set(key({x:p.x/STEP,y:p.y/STEP}),(usage.get(key({x:p.x/STEP,y:p.y/STEP}))??0)+1);
  const all=[a,...points,b], compact=all.filter((p,i)=>i===0 || i===all.length-1 || (p.x-all[i-1].x)*(all[i+1].y-p.y)!==(p.y-all[i-1].y)*(all[i+1].x-p.x));
  const path=compact.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ');cache.set(edge.key,path);return path;
}
