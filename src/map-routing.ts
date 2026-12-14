import { mapExits, mapRoutes, type MapRoute, type MapExit } from './map-exits';
import { mapConnections, connectionByRoute, type MapConnection } from './map-connections';
export type Point = { x: number; y: number };
export type Positions = Record<number, Point>;
export const NODE_RADIUS = 48, ROUTE_STEP = 6;
const LEAD = 60, CLEARANCE = 8;
export type Routed = {
  key: string; connection: string; reciprocal?: string;
  points: Point[]; channels: Point[]; path: string; length: number; monotone: boolean;
};
const gridKey = (p: Point) => `${p.x},${p.y}`;
const segmentKey = (a: Point, b: Point) => a.x < b.x || a.x === b.x && a.y < b.y
  ? `${gridKey(a)}:${gridKey(b)}` : `${gridKey(b)}:${gridKey(a)}`;
const exits = new Map(mapExits.map(exit => [exit.key, exit]));
const otherOffsets = [-36, -24, -12, 12, 36];
export function exitOffset(exit: MapExit) {
  if (['Up', 'Down'].includes(exit.direction.label)) return 24;
  if (!['Other', 'Auto'].includes(exit.direction.label)) return 0;
  const siblings = mapExits.filter(e => e.from === exit.from && ['Other', 'Auto'].includes(e.direction.label));
  return otherOffsets[siblings.findIndex(e => e.key === exit.key) % otherOffsets.length];
}
const perpendicular = (d: Point): Point => d.x === 0 ? { x: 1, y: 0 } : d.y === 0 ? { x: 0, y: 1 } : { x: -d.y, y: d.x };
type Terminal = { room: number; direction: Point; offset: number; owner: string };
const terminalForExit = (exit: MapExit): Terminal => ({ room: exit.from, direction: { x: exit.direction.dx, y: exit.direction.dy }, offset: exitOffset(exit), owner: exit.key });
const sourceTerminal = (route: MapRoute) => terminalForExit(exits.get(route.exit)!);

// Unpaired arrivals get their own uniformly spaced ports, reserving actual exit
// ports first. Reciprocal connections use the destination's real exit port.
const arrivals = new Map<string, Terminal>();
const occupied = new Map<string, Set<number>>();
const face = (room: number, d: Point) => `${room}:${d.x},${d.y}`;
for (const exit of mapExits) {
  const t = terminalForExit(exit), key = face(t.room, t.direction);
  const slots = occupied.get(key) ?? new Set<number>(); slots.add(t.offset); occupied.set(key, slots);
}
for (const connection of mapConnections) if (!connection.reverse) {
  const r = connection.forward, d = { x: -r.direction.dx, y: -r.direction.dy }, key = face(r.to, d);
  const slots = occupied.get(key) ?? new Set<number>();
  const candidates = [0, 6, -6, 12, -12, 18, -18, 24, -24, 30, -30, 36, -36];
  const offset = candidates.find(value => !slots.has(value) && Math.abs(value) * Math.hypot(perpendicular(d).x, perpendicular(d).y) < NODE_RADIUS - 6);
  if (offset === undefined) throw new Error(`No arrival port for ${r.key}`);
  slots.add(offset); occupied.set(key, slots);
  arrivals.set(r.key, { room: r.to, direction: d, offset, owner: `arrival:${r.key}` });
}
export function routeTerminals(route: MapRoute): [Terminal, Terminal] {
  const connection = connectionByRoute.get(route.key)!;
  const other = connection.forward.key === route.key ? connection.reverse : connection.forward;
  return [sourceTerminal(route), other ? sourceTerminal(other) : arrivals.get(route.key)!];
}
function terminalPort(positions: Positions, t: Terminal): Point {
  const p = positions[t.room], d = t.direction, v = perpendicular(d), norm = Math.hypot(d.x, d.y);
  const radius = Math.sqrt(NODE_RADIUS ** 2 - t.offset ** 2 * (v.x ** 2 + v.y ** 2));
  return { x: p.x + v.x * t.offset + d.x / norm * radius, y: p.y + v.y * t.offset + d.y / norm * radius };
}
export function exitPort(positions: Positions, exit: MapExit, to = exit.from, reverse = false): Point {
  return terminalPort(positions, reverse ? routeTerminals(mapRoutes.find(route => route.exit === exit.key && route.to === to)!)[1] : terminalForExit(exit));
}
const lead = (positions: Positions, t: Terminal): Point => {
  const p = positions[t.room], v = perpendicular(t.direction);
  return { x: (p.x + v.x * t.offset + t.direction.x * LEAD) / ROUTE_STEP, y: (p.y + v.y * t.offset + t.direction.y * LEAD) / ROUTE_STEP };
};
export function compactPoints(raw: Point[]): Point[] {
  const points: Point[] = [];
  for (const p of raw) {
    if (points.length && Math.hypot(p.x - points.at(-1)!.x, p.y - points.at(-1)!.y) < 1e-7) continue;
    while (points.length > 1) {
      const a = points.at(-2)!, b = points.at(-1)!;
      const cross = (b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x);
      const dot = (b.x - a.x) * (p.x - b.x) + (b.y - a.y) * (p.y - b.y);
      if (Math.abs(cross) > 1e-7 || dot < 0) break;
      points.pop();
    }
    points.push(p);
  }
  return points;
}
const pathOf = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
type Search = Point & { g: number; f: number; heading: number; lastX: number; lastY: number; previous?: Search };
class Heap {
  values: Search[] = [];
  push(item: Search) { let i = this.values.length; this.values.push(item); while (i) { const parent = (i - 1) >> 1; if (this.values[parent].f <= item.f) break; this.values[i] = this.values[parent]; i = parent; } this.values[i] = item; }
  pop() { const first = this.values[0], last = this.values.pop()!; if (this.values.length) { let i = 0; while (i * 2 + 1 < this.values.length) { let child = i * 2 + 1; if (child + 1 < this.values.length && this.values[child + 1].f < this.values[child].f) child++; if (this.values[child].f >= last.f) break; this.values[i] = this.values[child]; i = child; } this.values[i] = last; } return first; }
}
const moves = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
const opposite = (a: Point, b: Point) => a.x * b.x + a.y * b.y < 0;

class ChannelCapacityError extends Error {}

export function createRouter(positions: Positions) {
  const blocked = new Set<string>(), reserved = new Map<string, Set<string>>();
  const used = new Map<string, string>(), axes = new Map<string, Set<number>>();
  const cache = new Map<string, Routed>();
  let crossings = 0, bends = 0, monotoneConnections = 0;
  for (const p of Object.values(positions)) for (let x = -10; x <= 10; x++) for (let y = -10; y <= 10; y++)
    if (Math.hypot(x * ROUTE_STEP, y * ROUTE_STEP) <= NODE_RADIUS + CLEARANCE)
      blocked.add(gridKey({ x: p.x / ROUTE_STEP + x, y: p.y / ROUTE_STEP + y }));
  for (const connection of mapConnections) for (const t of routeTerminals(connection.forward)) {
    const key = gridKey(lead(positions, t)), owners = reserved.get(key) ?? new Set<string>();
    owners.add(connection.key); reserved.set(key, owners);
  }
  const xs = Object.values(positions).map(p => p.x / ROUTE_STEP), ys = Object.values(positions).map(p => p.y / ROUTE_STEP);
  const bounds = { left: Math.min(...xs) - 30, right: Math.max(...xs) + 30, top: Math.min(...ys) - 30, bottom: Math.max(...ys) + 30 };
  function routeConnection(connection: MapConnection) {
    const route = connection.forward, [source, target] = routeTerminals(route);
    const start = lead(positions, source), end = lead(positions, target);
    const distance = (p: Point) => Math.abs(p.x - end.x) + Math.abs(p.y - end.y);
    const stateKey=(p:Search)=>`${gridKey(p)}:${p.heading}:${p.lastX},${p.lastY}`;
    const reversalCost=200;
    const remainingReversals=(p:Point,lastX:number,lastY:number)=>{
      let count=0;
      for(const [last,delta,arrival] of [[lastX,Math.sign(end.x-p.x),-target.direction.x],[lastY,Math.sign(end.y-p.y),-target.direction.y]]){
        if(last && delta && last!==delta)count++;
        const next=delta||last;if(next && arrival && next!==arrival)count++;
      }
      return count*reversalCost;
    };
    function search(monotone: boolean): Point[] | undefined {
      const open = new Heap(), seen = new Map<string, number>();
      open.push({ ...start, g: 0, f: distance(start)+remainingReversals(start,source.direction.x,source.direction.y), heading: -1, lastX:source.direction.x, lastY:source.direction.y });
      let iterations = 0;
      while (open.values.length && iterations++ < 500000) {
        const current = open.pop();
        if ((seen.get(stateKey(current)) ?? Infinity) < current.g) continue;
        if (current.x === end.x && current.y === end.y) {
          const path: Point[] = []; for (let p: Search | undefined = current; p; p = p.previous) path.push({ x: p.x, y: p.y });
          return path.reverse();
        }
        for (let heading = 0; heading < moves.length; heading++) {
          const d = moves[heading], p = { x: current.x + d.x, y: current.y + d.y };
          if (current.heading >= 0 && (heading + 2) % 4 === current.heading) continue;
          if (current.heading < 0 && opposite(d, source.direction)) continue;
          if (p.x === end.x && p.y === end.y && opposite(d, { x: -target.direction.x, y: -target.direction.y })) continue;
          if (monotone && distance(p) > distance(current)) continue;
          if (p.x < bounds.left || p.x > bounds.right || p.y < bounds.top || p.y > bounds.bottom || blocked.has(gridKey(p))) continue;
          if (reserved.has(gridKey(p)) && !reserved.get(gridKey(p))!.has(connection.key)) continue;
          const segment = segmentKey(current, p);
          if (used.has(segment)) continue;
          const turning = current.heading >= 0 && current.heading !== heading;
          // Prefer few bends; moving away is considered only if a monotone
          // channel is impossible. Never add bends just to dodge a crossing.
          const lastX=d.x||current.lastX,lastY=d.y||current.lastY;
          const reversals=Number(!!d.x && !!current.lastX && d.x!==current.lastX)+Number(!!d.y && !!current.lastY && d.y!==current.lastY);
          const atEnd=p.x===end.x && p.y===end.y;
          const g = current.g + 1 + (turning ? 30 : 0) + reversals*reversalCost + (atEnd?remainingReversals(p,lastX,lastY):0);
          const next={...p,g,f:g+distance(p)+(atEnd?0:remainingReversals(p,lastX,lastY)),heading,lastX,lastY,previous:current};
          const key = stateKey(next);
          if (g >= (seen.get(key) ?? Infinity)) continue;
          seen.set(key, g); open.push(next);
        }
      }
    }
    let grid = search(true), monotone = !!grid;
    grid ??= search(false);
    if (!grid) throw new ChannelCapacityError(`No free routing channel for ${connection.key}`);
    if (monotone) monotoneConnections++;
    for (let i = 1; i < grid.length; i++) {
      used.set(segmentKey(grid[i - 1], grid[i]), connection.key);
      const axis = grid[i].x === grid[i - 1].x ? 1 : 0, at = axes.get(gridKey(grid[i])) ?? new Set<number>();
      if (at.has(1 - axis) && i < grid.length - 1) crossings++;
      at.add(axis); axes.set(gridKey(grid[i]), at);
    }
    const channels = compactPoints(grid.map(p => ({ x: p.x * ROUTE_STEP, y: p.y * ROUTE_STEP })));
    bends += Math.max(0, channels.length - 2);
    const points = compactPoints([terminalPort(positions, source), ...channels, terminalPort(positions, target)]);
    const length = points.slice(1).reduce((total, p, i) => total + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    cache.set(route.key, { key: route.key, connection: connection.key, reciprocal: connection.reverse?.key, points, channels, path: pathOf(points), length, monotone });
    if (connection.reverse) {
      const reversePoints = [...points].reverse();
      cache.set(connection.reverse.key, { key: connection.reverse.key, connection: connection.key, reciprocal: route.key, points: reversePoints, channels: [...channels].reverse(), path: pathOf(reversePoints), length, monotone });
    }
  }
  // Reserve the most constrained port pairs first, then shorter connections.
  // Track centers are exactly ROUTE_STEP apart, without post-offsets.
  const ordered = [...mapConnections].sort((a, b) => {
    const length = (c: MapConnection) => { const p = positions[c.forward.from], q = positions[c.forward.to]; return Math.abs(p.x - q.x) + Math.abs(p.y - q.y); };
    const constraints=(c:MapConnection)=>{
      const [source,target]=routeTerminals(c.forward),p=positions[source.room],q=positions[target.room];
      return Number((q.x-p.x)*source.direction.x+(q.y-p.y)*source.direction.y<0)+Number((p.x-q.x)*target.direction.x+(p.y-q.y)*target.direction.y<0);
    };
    return constraints(b)-constraints(a) || length(a) - length(b) || a.key.localeCompare(b.key);
  });
  for (const connection of ordered) routeConnection(connection);
  return {
    route: (route: MapRoute) => cache.get(route.key)!,
    metrics: () => ({ overlap: 0, crossings, bends, connections: mapConnections.length, monotoneConnections, returnConnections: mapConnections.length - monotoneConnections }),
  };
}
export function evaluateLayout(positions: Positions) {
  const router = createRouter(positions), routes = mapRoutes.map(router.route);
  const sumSquaredLengths = routes.reduce((sum, route) => sum + route.length ** 2, 0);
  let directionPenalty = 0;
  for (const route of mapRoutes) if (!route.special) {
    const a = positions[route.from], b = positions[route.to], d = route.direction;
    directionPenalty += Math.max(0, -(b.x - a.x) * d.dx) ** 2 + Math.max(0, -(b.y - a.y) * d.dy) ** 2;
  }
  const metrics = { sumSquaredLengths, directionPenalty, ...router.metrics() };
  return { routes, metrics, score: sumSquaredLengths + directionPenalty * 2 + metrics.crossings * 400 + metrics.bends * 144 };
}

/** Expand channel capacity in small increments only when tracks cannot fit. */
export function fitChannelLayout(original: Positions) {
  let failure: unknown;
  for (let attempt = 0; attempt <= 8; attempt++) {
    const expansion = 1 + attempt / 16;
    const positions: Positions = Object.fromEntries(Object.entries(original).map(([id, p]) => [id, {
      x: Math.round(p.x * expansion / ROUTE_STEP) * ROUTE_STEP,
      y: Math.round(p.y * expansion / ROUTE_STEP) * ROUTE_STEP,
    }]));
    try { return { positions, expansion, evaluation: evaluateLayout(positions) }; }
    catch (error) { if (!(error instanceof ChannelCapacityError)) throw error; failure = error; }
  }
  throw failure;
}
export const routingAlgorithm = 'Uniform channels; monotone-first minimum-bend routing; shared reciprocal connectors';
