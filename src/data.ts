import normalizedData from "./game-data.json";
import type { AdventureData } from "./parse-data";
export { parseAdventure } from "./parse-data";
export type { AdventureData, AdventureObject, TravelRule } from "./parse-data";

/** Complete, generated 1977 game database. Run npm run data:import to refresh. */
export const gameData: AdventureData = normalizedData;
