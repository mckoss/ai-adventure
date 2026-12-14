import layout from './map-layout.json';
import { exitPort, NODE_RADIUS, type Positions, type Routed } from './map-routing';
import type { MapExit, MapRoute } from './map-exits';
export { NODE_RADIUS };
export const positions:Positions=layout.positions;
export const layoutReport=layout.report;
const routes=layout.routes as Record<string,Routed>;
export function routedEdge(route:MapRoute):Routed {const result=routes[route.key];if(!result)throw new Error(`Missing generated map route ${route.key}; run npm run map:optimize`);return result;}
export const routeEdge=(route:MapRoute)=>routedEdge(route).path;
export const port=(exit:MapExit)=>exitPort(positions,exit);
export function stubEnd(exit:MapExit){const p=port(exit),d=exit.direction;return {x:p.x+d.dx*34,y:p.y+d.dy*34};}
export function stubPath(exit:MapExit){const p=port(exit),end=stubEnd(exit);return `M${p.x},${p.y} L${end.x},${end.y}`;}
