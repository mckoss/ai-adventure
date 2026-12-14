import { mapExits, mapRoutes, type MapRoute, type MapExit } from './map-exits';
export type Point={x:number;y:number};
export type Positions=Record<number,Point>;
export const NODE_RADIUS=48, ROUTE_STEP=12;
export type Routed={key:string;points:Point[];path:string;length:number};
const gridKey=(p:Point)=>`${p.x},${p.y}`;
const segmentKey=(a:Point,b:Point)=>a.x<b.x || a.x===b.x&&a.y<b.y?`${gridKey(a)}:${gridKey(b)}`:`${gridKey(b)}:${gridKey(a)}`;
const otherOffsets=[-36,-24,-12,12,36];
export function exitOffset(exit:MapExit){
  if(['Up','Down'].includes(exit.direction.label))return 24;
  if(!['Other','Auto'].includes(exit.direction.label))return 0;
  const siblings=mapExits.filter(e=>e.from===exit.from && ['Other','Auto'].includes(e.direction.label));
  return otherOffsets[siblings.findIndex(e=>e.key===exit.key)%otherOffsets.length];
}
export function exitPort(positions:Positions,exit:MapExit,to=exit.from,reverse=false):Point{
  const p=positions[to],d=exit.direction,sign=reverse?-1:1,offset=exitOffset(exit);
  const r=offset?Math.sqrt(NODE_RADIUS**2-offset**2):NODE_RADIUS/Math.hypot(d.dx,d.dy);
  return {x:p.x+offset+d.dx*r*sign,y:p.y+d.dy*r*sign};
}
const pathOf=(points:Point[])=>points.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ');
type Search={x:number;y:number;g:number;f:number;axis:number;previous?:Search};
class Heap{
  values:Search[]=[];
  push(item:Search){let i=this.values.length;this.values.push(item);while(i){const parent=(i-1)>>1;if(this.values[parent].f<=item.f)break;this.values[i]=this.values[parent];i=parent;}this.values[i]=item;}
  pop(){const first=this.values[0],last=this.values.pop()!;if(this.values.length){let i=0;while(i*2+1<this.values.length){let child=i*2+1;if(child+1<this.values.length && this.values[child+1].f<this.values[child].f)child++;if(this.values[child].f>=last.f)break;this.values[i]=this.values[child];i=child;}this.values[i]=last;}return first;}
}
export function createRouter(positions:Positions){
  const step=ROUTE_STEP,blocked=new Set<string>(),usedSegments=new Map<string,number>(),usedAxes=new Map<string,Set<number>>();
  for(const p of Object.values(positions))for(let x=-6;x<=6;x++)for(let y=-6;y<=6;y++)if(Math.hypot(x*step,y*step)<=NODE_RADIUS+16)blocked.add(gridKey({x:p.x/step+x,y:p.y/step+y}));
  const xs=Object.values(positions).map(p=>p.x/step),ys=Object.values(positions).map(p=>p.y/step);
  const bounds={left:Math.min(...xs)-12,right:Math.max(...xs)+12,top:Math.min(...ys)-12,bottom:Math.max(...ys)+12};
  let overlap=0,crossings=0;
  function route(route:MapRoute):Routed {
    const exit=mapExits.find(e=>e.key===route.exit)!,d=exit.direction,offset=exitOffset(exit);
    const a=exitPort(positions,exit),b=exitPort(positions,exit,route.to,true);
    const lead=(id:number,sign:number)=>({x:(positions[id].x+offset)/step+d.dx*6*sign,y:positions[id].y/step+d.dy*6*sign});
    const start=lead(route.from,1),end=lead(route.to,-1),manhattan=(p:Point)=>Math.abs(p.x-end.x)+Math.abs(p.y-end.y);

    const open=new Heap(),seen=new Map<string,number>();open.push({...start,g:0,f:manhattan(start),axis:-1});
    let result:Search|undefined,iterations=0;
    while(open.values.length && iterations++<300000){
      const current=open.pop();if(current.x===end.x && current.y===end.y){result=current;break;}
      const ck=gridKey(current)+':'+current.axis;if((seen.get(ck)??Infinity)<current.g)continue;
      for(const [dx,dy,axis] of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]){
        const p={x:current.x+dx,y:current.y+dy};if(p.x<bounds.left||p.x>bounds.right||p.y<bounds.top||p.y>bounds.bottom||blocked.has(gridKey(p)))continue;
        const segment=segmentKey(current,p);
        const g=current.g+1+(current.axis>=0&&current.axis!==axis?.25:0)+(usedSegments.get(segment)??0)*.2+(usedAxes.get(gridKey(p))?.has(1-axis)?.15:0);
        if(g>=(seen.get(gridKey(p)+':'+axis)??Infinity))continue;
        seen.set(gridKey(p)+':'+axis,g);
        open.push({...p,g,f:g+manhattan(p),axis,previous:current});
      }
    }
    if(!result)throw new Error(`Cannot route ${route.key}; iterations ${iterations}; start ${gridKey(start)} blocked ${blocked.has(gridKey(start))}; end ${gridKey(end)} blocked ${blocked.has(gridKey(end))}`);
    const grid:Point[]=[];for(let item:Search|undefined=result;item;item=item.previous)grid.push({x:item.x,y:item.y});grid.reverse();
    for(let i=1;i<grid.length;i++){
      const key=segmentKey(grid[i-1],grid[i]),axis=grid[i].x===grid[i-1].x?1:0;
      overlap+=usedSegments.get(key)??0;usedSegments.set(key,(usedSegments.get(key)??0)+1);
      const axes=usedAxes.get(gridKey(grid[i]))??new Set<number>();if(axes.has(1-axis))crossings++;axes.add(axis);usedAxes.set(gridKey(grid[i]),axes);
    }
    // Parallel lanes use a unique fractional grid offset per command. Different
    // exits from one source cannot share horizontal/vertical stretches; alternative
    // outcomes of the same command intentionally share their departure lane.
    const siblings=mapExits.filter(e=>e.from===exit.from),index=siblings.findIndex(e=>e.key===exit.key);
    const lane=(index+1)*Math.min(Math.SQRT2,11/(siblings.length+Math.SQRT2));
    const raw=[a,{x:start.x*step,y:start.y*step},...grid.map(p=>({x:p.x*step+lane,y:p.y*step+lane})),{x:end.x*step,y:end.y*step},b];
    const all=raw.filter((p,i)=>i===0 || Math.hypot(p.x-raw[i-1].x,p.y-raw[i-1].y)>1e-8);
    const points=all.filter((p,i)=>i===0||i===all.length-1||Math.abs((p.x-all[i-1].x)*(all[i+1].y-p.y)-(p.y-all[i-1].y)*(all[i+1].x-p.x))>1e-7);
    const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
    return {key:route.key,points,path:pathOf(points),length};
  }
  return {route,metrics:()=>({overlap,crossings})};
}
export function evaluateLayout(positions:Positions){
  const router=createRouter(positions),routes=mapRoutes.map(router.route);
  const sumSquaredLengths=routes.reduce((sum,r)=>sum+r.length*r.length,0);
  let directionPenalty=0;
  for(const route of mapRoutes)if(!route.special){const a=positions[route.from],b=positions[route.to],d=route.direction;directionPenalty+=Math.max(0,-(b.x-a.x)*d.dx)**2+Math.max(0,-(b.y-a.y)*d.dy)**2;}
  const metrics={sumSquaredLengths,directionPenalty,...router.metrics()};
  const score=sumSquaredLengths+directionPenalty*2+metrics.crossings*400+metrics.overlap*144;
  return {routes,metrics,score};
}
