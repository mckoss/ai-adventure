import { mapRoutes, type MapRoute } from './map-exits';

export type MapConnection = { key: string; forward: MapRoute; reverse?: MapRoute };

// Match reciprocal commands one-to-one. Prefer conventional opposite bearings,
// but retain unusual pairs (such as north/north) at their actual command ports.
const remaining = new Set(mapRoutes.map(route => route.key));
export const mapConnections: MapConnection[] = [];
for (const forward of mapRoutes) {
  if (!remaining.delete(forward.key)) continue;
  const candidates = mapRoutes.filter(route => remaining.has(route.key) && route.from === forward.to && route.to === forward.from);
  const rank = (route: MapRoute) =>
    Math.abs(route.direction.dx + forward.direction.dx) + Math.abs(route.direction.dy + forward.direction.dy) +
    Number(route.special !== forward.special) * .1;
  candidates.sort((a, b) => rank(a) - rank(b) || a.key.localeCompare(b.key));
  const reverse = candidates[0];
  if (reverse) remaining.delete(reverse.key);
  mapConnections.push({ key: reverse ? [forward.key, reverse.key].sort().join('=') : forward.key, forward, reverse });
}
export const connectionByRoute = new Map(mapConnections.flatMap(connection =>
  [connection.forward, ...(connection.reverse ? [connection.reverse] : [])].map(route => [route.key, connection] as const)));
