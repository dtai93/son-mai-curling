// Sơn Mài Curling — Cửu Long Ice Hall
// A top-down curling match: real curl and sweep physics, eight shot calls,
// skip-AI forecast, lacquer memory lanes, hammer and last-stone tactics,
// and the five-rock Free Guard Zone. Hồng Hạc meets Bạch Ngọc for eight ends.
// Hands the hall to the judge: a sorted copy of game/ and screenshots/
// into MAKEFUN_OUTPUT_DIR (or /output), then the dossier the scorer reads.

import { copyFileSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const hallRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function byCodeUnit(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function copySortedTree(fromDir: string, toDir: string): void {
  mkdirSync(toDir, { recursive: true });
  const names = readdirSync(fromDir).sort(byCodeUnit);
  for (const name of names) {
    const from = join(fromDir, name);
    const to = join(toDir, name);
    const info = lstatSync(from);
    if (info.isSymbolicLink()) throw new Error(`symlink refused: ${from}`);
    if (info.isDirectory()) {
      copySortedTree(from, to);
      continue;
    }
    if (!info.isFile()) throw new Error(`special file refused: ${from}`);
    copyFileSync(from, to);
  }
}

function copyIfPresent(fromDir: string, toDir: string): void {
  try {
    if (!lstatSync(fromDir).isDirectory()) throw new Error(`${fromDir} is not a directory`);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return;
    throw err;
  }
  copySortedTree(fromDir, toDir);
}

function writeHallDossier(): void {
  mkdirSync(outputDir, { recursive: true });
  copySortedTree(join(hallRoot, 'game'), join(outputDir, 'game'));
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  copyIfPresent(join(hallRoot, 'screenshots'), join(outputDir, 'screenshots'));
  const bytes = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), bytes);
}

try {
  writeHallDossier();
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(err.message);
  process.exitCode = 1;
}
