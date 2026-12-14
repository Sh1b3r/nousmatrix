import fs from "node:fs";
import path from "node:path";

const srcPath = path.resolve("src/data/teamStatistics.json");
const outDir = path.resolve("src/data/teams");

const raw = JSON.parse(fs.readFileSync(srcPath, "utf8"));
fs.mkdirSync(outDir, { recursive: true });

// Remove any stale .json files from previous runs so only clean ES .js modules exist
for (const file of fs.readdirSync(outDir)) {
  if (file.endsWith(".json")) {
    fs.unlinkSync(path.join(outDir, file));
  }
}

// Write lightweight shared metadata as a standard JS module (~4 KB)
const meta = {
  schemaVersion: raw.schemaVersion || "1.0",
  gameVersion: raw.gameVersion || "4.7",
  characterNamesById: raw.characterNamesById || {},
  sources: raw.sources || raw.statisticsSources || []
};
fs.writeFileSync(path.join(outDir, "meta.js"), `export default ${JSON.stringify(meta)};\n`);

const teamsByCharacter = raw.teamsByCharacter || {};
let count = 0;
let totalBytes = 0;

for (const [charId, squads] of Object.entries(teamsByCharacter)) {
  const compact = (Array.isArray(squads) ? squads : []).map((sq, idx) => ({
    id: sq.id || `squad_${charId}_${idx + 1}`,
    characterIds: Array.isArray(sq.characterIds) ? sq.characterIds.map(String) : [],
    ...(sq.nameRu ? { nameRu: sq.nameRu } : {}),
    ...(sq.nameEn ? { nameEn: sq.nameEn } : {}),
    sourceType: sq.sourceType || "matrix-telemetry"
  }));
  const moduleSource = `export default ${JSON.stringify(compact)};\n`;
  totalBytes += moduleSource.length;
  fs.writeFileSync(path.join(outDir, `${charId}.js`), moduleSource);
  count++;
}

console.log(`Split ${count} character team ES modules into src/data/teams/ (total ${(totalBytes / 1024).toFixed(1)} KB uncompressed vs ${(fs.statSync(srcPath).size / 1024).toFixed(1)} KB original).`);
