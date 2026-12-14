import { gameData } from './data';
import type { GameState, Movement } from './engine';

export type Direction = { label: string; dx: number; dy: number };
export const directions: Record<number, Direction> = {
  45:{label:'N',dx:0,dy:-1},47:{label:'NE',dx:1,dy:-1},43:{label:'E',dx:1,dy:0},
  48:{label:'SE',dx:1,dy:1},46:{label:'S',dx:0,dy:1},49:{label:'SW',dx:-1,dy:1},
  44:{label:'W',dx:-1,dy:0},50:{label:'NW',dx:-1,dy:-1},
  29:{label:'Up',dx:0,dy:-1},30:{label:'Down',dx:0,dy:1},
};
export type CaveEdge = { key:string; from:number; to:number; motions:number[]; direction:Direction; special:boolean };
export const roomIds = Object.keys(gameData.long).map(Number).sort((a,b)=>a-b);
const rooms = new Set(roomIds);
export function motionName(motion:number) {
  if (directions[motion]) return directions[motion].label;
  if (motion === 1) return 'Auto';
  return Object.entries(gameData.vocabulary).find(([,values])=>values.includes(motion))?.[0] ?? 'Passage';
}

/** Enumerate possible outcomes using the engine's ordered conditional fall-through.
 * Messages are not rooms. These routes describe possibilities, not open doors. */
export function buildGraph(): CaveEdge[] {
  const edges = new Map<string,CaveEdge>();
  for (const from of roomIds) {
    const rules=gameData.travel[from] ?? [];
    const motions=[...new Set(rules.flatMap(rule=>rule.motions))];
    for (const motion of motions) {
      let i=rules.findIndex(rule=>rule.motions.includes(motion) || rule.motions.includes(1));
      for (;i>=0 && i<rules.length;i++) {
        const rule=rules[i];
        let to=rule.destination;
        if (to===301) to=199-from;
        if (to===303) to=gameData.placements[33].place+gameData.placements[33].fixed-from;
        if (rooms.has(to)) {
          const key=`${from}:${to}:${directions[motion] ? motion : 'other'}`;
          const edge=edges.get(key);
          if (edge) edge.motions.push(motion);
          else edges.set(key,{key,from,to,motions:[motion],direction:directions[motion] ?? {label:motion===1?'Auto':'Other',dx:0,dy:1},special:!directions[motion] || motion===29 || motion===30});
        }
        // 302 drops the emerald and always continues, even when unconditional.
        if (rule.destination!==302 && (rule.condition===0 || rule.condition===100)) break;
        while(i+1<rules.length && rules[i+1].encoded===rule.encoded) i++;
      }
    }
  }
  // Synonyms such as ENTER share an existing directional route to the same room.
  for (const [key,edge] of edges) if (edge.special && !directions[edge.motions[0]] && edge.motions[0]!==1) {
    const cardinal=[...edges.values()].find(e=>e.from===edge.from && e.to===edge.to && !e.special);
    if (cardinal && !edge.motions.some(m=>[62,65,71].includes(m))) { cardinal.motions.push(...edge.motions); edges.delete(key); }
  }
  return [...edges.values()].sort((a,b)=>a.from-b.from || a.to-b.to || a.key.localeCompare(b.key));
}
export const caveEdges=buildGraph();
/** Prefer an available compass command without changing stored travel keys. */
export function preferredEdge(edge:CaveEdge):CaveEdge {
  return edge.special ? caveEdges.find(other=>other.from===edge.from && other.to===edge.to && !other.special) ?? edge : edge;
}
export function routeLabel(edge:CaveEdge) {
  const preferred=preferredEdge(edge);
  const name=motionName(preferred.motions[0]);
  const expanded:Record<string,string>={DEPRE:'Depression',PLOVE:'Plover',ACROS:'Across',ENTRA:'Entrance',CANYO:'Canyon',FORWA:'Forward',UPSTR:'Upstream',DOWNS:'Downstream'};
  return preferred.special ? expanded[name] ?? name : '';
}
export const secretMotions = new Set([62,65,71]);
export type Exploration = { version:1; visited:number[]; traveled:string[]; usedSecretWords?:number[] };
function savedSecretWords(words:unknown){
  const valid=Array.isArray(words)?[...new Set(words.filter((word):word is number=>typeof word==='number' && secretMotions.has(word)))]:[];
  return valid.length?{usedSecretWords:valid}:{};
}
export function restoreExploration(value:unknown, game:GameState):Exploration {
  const data=value as Partial<Exploration> | undefined;
  const valid=data?.version===1 && Array.isArray(data.visited) && Array.isArray(data.traveled);
  const visited=valid ? data.visited! : roomIds.filter(id=>game.visits[id]>0);
  const known=new Set(caveEdges.map(e=>e.key));
  return {version:1, visited:[...new Set([...visited.filter(id=>rooms.has(id)),game.location].filter(id=>rooms.has(id)))],
    traveled:valid ? [...new Set(data.traveled!.filter(key=>known.has(key)))] : [], ...savedSecretWords(valid?data.usedSecretWords:undefined)};
}
export function explore(previous:Exploration, movements:Movement[], game:GameState, command=""):Exploration {
  const visited=new Set(previous.visited), traveled=new Set(previous.traveled);
  for (const move of movements) {
    if(rooms.has(move.from)) visited.add(move.from);
    if(rooms.has(move.to)) visited.add(move.to);
    for (const edge of caveEdges) if(edge.from===move.from && edge.to===move.to && edge.motions.includes(move.motion)) traveled.add(edge.key);
  }
  if(rooms.has(game.location)) visited.add(game.location);
  const words=command.trim().toUpperCase().split(/\s+/).map(word=>word.slice(0,5));
  const keyword=words[0]==='SAY'?words[1]:words[0];
  const used=[...(previous.usedSecretWords??[]),...(gameData.vocabulary[keyword]??[]).filter(motion=>secretMotions.has(motion)),...movements.map(move=>move.motion).filter(motion=>secretMotions.has(motion))];
  return {version:1,visited:[...visited],traveled:[...traveled],...savedSecretWords(used)};
}
export function visibleMap(exploration:Exploration, debug:boolean, current:number) {
  const visible=new Set(debug ? roomIds : [...exploration.visited,current].filter(id=>rooms.has(id)));
  const traveled=new Set(caveEdges.filter(e=>exploration.traveled.includes(e.key)).map(e=>preferredEdge(e).key));
  const displayed=[...new Map(caveEdges.map(e=>{const preferred=preferredEdge(e);return [preferred.key,preferred];})).values()];
  const edges=displayed.filter(e=>visible.has(e.from) && visible.has(e.to) && (debug || traveled.has(e.key)));
  // An untraveled exit reveals only its source and direction, never a destination.
  const stubs=new Map<string,{from:number;direction:Direction;special:boolean}>();
  if(!debug) for(const edge of displayed) if(visible.has(edge.from) && !traveled.has(edge.key)) {
    const key=`${edge.from}:${edge.direction.label}`;
    stubs.set(key,{from:edge.from,direction:edge.direction,special:edge.special});
  }
  return {nodes:roomIds.filter(id=>visible.has(id)),edges,stubs:[...stubs.values()]};
}
