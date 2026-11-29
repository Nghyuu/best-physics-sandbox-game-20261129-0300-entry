// main.ts — entrypoint for the Tumbleworks make.fun entry (Node 22 stdlib only).
// Copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR and writes
// dossier.json there via the vendored buildDossier.
import { cpSync, existsSync, mkdirSync, chmodSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) {
  throw new Error('MAKEFUN_OUTPUT_DIR is not set (refusing to guess an output directory)');
}

mkdirSync(outDir, { recursive: true });

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
if (existsSync(shotsDir)) {
  cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });
}

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
try {
  chmodSync(dossierPath, 0o644);
} catch {
  // the dossier is written; a chmod failure must not fail the entry
}

console.log(`dossier written: ${dossierPath} (${dossier.length} bytes)`);
