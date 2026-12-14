import { gameData } from './data';
import { OBJECT as O, type GameState } from './engine';
import { itemAsset } from './room-items';
import { objectAssets } from './object-assets';

export function takeCommand(id: number) {
  const word = Object.entries(gameData.vocabulary).find(([, meanings]) => meanings.includes(1000 + id))?.[0];
  return word ? 'TAKE ' + word : undefined;
}
export function objectLabel(id: number) {
  return objectAssets[String(id)]?.label ?? gameData.objects[id]?.inventory.replace(/^\*/, '') ?? 'Object';
}
export function inventoryItems(game: GameState) {
  return Object.keys(gameData.objects).map(Number)
    .filter(id => game.place[id] === -1 && id !== O.WATER && id !== O.OIL)
    .map(id => {
      const prop = game.prop[id] < 0 ? -1 - game.prop[id] : game.prop[id];
      const asset = itemAsset(id, prop);
      return { id, asset: Object.hasOwn(objectAssets, asset) ? asset : undefined, label: objectLabel(id) };
    });
}
