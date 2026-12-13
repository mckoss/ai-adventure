import { readFileSync, writeFileSync } from "node:fs";
import { parseAdventure } from "../src/parse-data.ts";

const original = new URL(
  "../original/1977-crowther-woods/advent.dat",
  import.meta.url,
);
const destination = new URL("../src/game-data.json", import.meta.url);
const normalized = `${JSON.stringify(parseAdventure(readFileSync(original, "utf8")), null, 2)}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(destination, "utf8") !== normalized) {
    console.error(
      "src/game-data.json differs from the original data. Run npm run data:import.",
    );
    process.exitCode = 1;
  } else console.log("Generated game data matches the original database.");
} else {
  writeFileSync(destination, normalized);
  console.log("Generated src/game-data.json from the original 1977 database.");
}
