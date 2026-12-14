import { gameData } from './data';
import { caveEdges, directions, motionName, roomIds, secretMotions, type Direction, type Exploration } from './cave-graph';
export type Guard={condition:number;pass:boolean};
export type Outcome={to:number;guards:Guard[];via:number[];message?:number;note?:string;restricted?:boolean};
export type MapExit={key:string;from:number;motion:number;aliases:number[];command:string;direction:Direction;special:boolean;outcomes:Outcome[]};
export type MapRoute={key:string;exit:string;from:number;to:number;direction:Direction;special:boolean;conditional:boolean};
const knownRooms=new Set(roomIds);
const names:Record<number,string>={1:'Automatic',4:'Upstream',5:'Downstream',29:'Up',30:'Down',43:'East',44:'West',45:'North',46:'South',47:'Northeast',48:'Southeast',49:'Southwest',50:'Northwest',63:'Depression',64:'Entrance',66:'Secret',71:'Plover'};
export const commandName=(motion:number)=>names[motion] ?? motionName(motion);
/** A used word is known globally, but visiting its destination alone reveals nothing. */
export function mapCommandLabel(exit:MapExit,exploration:Exploration,debug:boolean){
  if(debug || !secretMotions.has(exit.motion))return exit.command;
  const used=exploration.usedSecretWords?.includes(exit.motion) || caveEdges.some(edge=>exploration.traveled.includes(edge.key) && edge.motions.includes(exit.motion));
  return used?exit.command:'<secret word>';
}


// A failed property check constrains subsequent checks of that same property.
// Random checks are fresh rolls, so their truth values must not be memoized.
function possible(guards:Guard[]) {
  const facts=new Map<number,boolean>(), properties=new Map<number,{equal?:number;not:Set<number>}>();
  for(const {condition:c,pass} of guards) {
    if(c===0 || c===100){if(!pass)return false;continue;}
    if(c<100)continue;
    if(c<=300){if(facts.has(c) && facts.get(c)!==pass)return false;facts.set(c,pass);continue;}
    const id=c%100,value=Math.floor(c/100)-3, state=properties.get(id)??{not:new Set<number>()};
    if(pass){if(state.equal===value)return false;state.not.add(value);}
    else {if(state.equal!==undefined && state.equal!==value || state.not.has(value))return false;state.equal=value;}
    properties.set(id,state);
  }
  return true;
}
function normalized(guards:Guard[]){return guards.filter((g,i)=>g.condition>0 && g.condition!==100 && (g.condition<100 || guards.findIndex(p=>p.condition===g.condition && p.pass===g.pass)===i));}
function outcomes(from:number,motion:number,prior:Guard[]=[],via:number[]=[],depth=0):Outcome[] {
  if(depth>12)return [];
  const rules=gameData.travel[from]??[];let i=rules.findIndex(r=>r.motions.includes(motion)||r.motions.includes(1));
  if(i<0)return [];
  const result:Outcome[]=[];let failed=[...prior];
  for(;i<rules.length;i++){
    const rule=rules[i],c=rule.condition, pass=normalized([...failed,{condition:c,pass:true}]);
    if(possible(pass)){
      let to=rule.destination;
      if(to===302){ // The emerald is dropped and travel resumes at the next distinct row.
        let next=i+1;while(next<rules.length && rules[next].encoded===rule.encoded)next++;
        const target=rules[next]?.destination;
        if(target && knownRooms.has(target))result.push({to:target,guards:pass,via,note:'The emerald is left behind.'});
      } else {
        let note:string|undefined;
        const restricted=to===301 || to===303;
        if(to===301){to=199-from;note='Only with empty hands, or carrying just the emerald.';}
        if(to===303){to=gameData.placements[33].place+gameData.placements[33].fixed-from;note='Subject to the troll and bridge; taking the bear is fatal.';}
        if(to>500)result.push({to:from,guards:pass,via,message:to-500});
        else if(to===0)result.push({to:via.at(-1)??from,guards:pass,via,note:'Fatal outcome.'});
        else if(knownRooms.has(to)){
          if(gameData.travel[to]?.[0]?.motions.includes(1)) result.push(...outcomes(to,1,pass,[...via,to],depth+1).map(o=>({...o,note:note??o.note,restricted:restricted||o.restricted})));
          else result.push({to,guards:pass,via,note,restricted});
        }
      }
    }
    if(c===0 || c===100)break;
    failed=normalized([...failed,{condition:c,pass:false}]);if(!possible(failed))break;
    while(i+1<rules.length && rules[i+1].encoded===rule.encoded)i++;
  }
  return result;
}
const signature=(list:Outcome[])=>JSON.stringify(list.map(o=>[o.to,o.message??0,o.note??'',o.guards.map(g=>`${g.condition}:${g.pass}`).sort()]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
export function buildExits():MapExit[]{
  const result:MapExit[]=[];
  for(const from of roomIds){
    const motions=[...new Set((gameData.travel[from]??[]).flatMap(r=>r.motions))];
    const exits=motions.map(motion=>({key:`${from}/${motion}`,from,motion,aliases:[motion],command:commandName(motion),direction:directions[motion]??{label:motion===1?'Auto':'Other',dx:0,dy:1},special:!directions[motion]||motion===29||motion===30,outcomes:outcomes(from,motion)})).filter(e=>e.outcomes.length);
    const retained:MapExit[]=[];
    for(const exit of exits.sort((a,b)=>Number(a.special)-Number(b.special)||a.motion-b.motion)){
      const equivalent=exit.special?retained.find(e=>signature(e.outcomes)===signature(exit.outcomes)):undefined;
      if(equivalent)equivalent.aliases.push(exit.motion);else retained.push(exit);
    }
    result.push(...retained);
  }
  return result;
}
export const mapExits=buildExits();
export const mapRoutes:MapRoute[]=mapExits.flatMap(exit=>[...new Set(exit.outcomes.filter(o=>o.to!==exit.from).map(o=>o.to))].map(to=>({key:`${exit.key}>${to}`,exit:exit.key,from:exit.from,to,direction:exit.direction,special:exit.special,conditional:exit.outcomes.some(o=>o.guards.length>0||o.restricted)})));
export function conditionText(guards:Guard[]):string {
  return normalized(guards).map(({condition:c,pass})=>{
    if(c<100)return `${pass?c:100-c}% chance`;
    const id=c%100,name=(gameData.objects[id]?.inventory??'object').replace(/^\*/, '').toLowerCase();
    if(c<=200)return `${pass?'carrying':'not carrying'} ${name}`;
    if(c<=300)return `${name} ${pass?'is':'is not'} here or carried`;
    const value=Math.floor(c/100)-3;
    if(id===11 && value===0)return pass?'snake removed':'snake still blocks the way';
    if(id===3 && value===0)return pass?'grate unlocked':'grate locked';
    if(id===12 && value===1)return pass?'crystal bridge absent':'crystal bridge present';
    const description=gameData.objects[id]?.states[value]?.replace(/^>\$<\s*/, '').trim();
    return `${pass?'unless':'when'} ${description && description.length<120 ? description.toLowerCase() : `${name} is in state ${value}`}`;
  }).join('; ') || 'No travel-table condition';
}
export function outcomeKnown(exit:MapExit,outcome:Outcome,exploration:Exploration) {
  if(!exploration.visited.includes(outcome.to))return false;
  const path=[exit.from,...outcome.via,outcome.to];
  return path.slice(1).every((to,i)=>to===path[i] && i>0 || caveEdges.some(e=>
    e.from===path[i] && e.to===to && e.motions.some(m=>i===0?exit.aliases.includes(m):m===1) && exploration.traveled.includes(e.key)));

}
export function exitView(exploration:Exploration,debug:boolean,current:number){
  const visible=new Set(debug?roomIds:[...exploration.visited,current]);
  const exits=mapExits.filter(e=>visible.has(e.from)).map(exit=>{
    const known=exit.outcomes.filter(o=>debug || outcomeKnown(exit,o,exploration));
    return {exit,known,unexplored:known.length<exit.outcomes.length};
  });
  const routes=mapRoutes.filter(r=>visible.has(r.to) && exits.some(e=>e.exit.key===r.exit && e.known.some(o=>o.to===r.to)));
  return {nodes:roomIds.filter(id=>visible.has(id)),exits,routes};
}
