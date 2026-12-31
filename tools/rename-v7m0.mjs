#!/usr/bin/env node
/** v7-M0 G4: rename game/src modules to self-describing feature names.
 *
 * Coordinator runs this ONCE at integration (workers A/B may still be
 * editing the old filenames until then):
 *   node tools/rename-v7m0.mjs            apply the rename
 *   node tools/rename-v7m0.mjs --dry-run  print the plan, write nothing
 *
 * Idempotent: a second run reports every file already renamed and
 * changes nothing. Fails loudly (exit 1, nothing written) when a
 * source file is missing, when BOTH the old and new name exist
 * (ambiguous — a human must pick), or when the Gold-Jade Knot
 * re-export file already exists with different content.
 *
 * Scope: moves files in game/src/, rewrites relative import strings
 * ('./x.js', '../game/src/x.js', extensionless './x') in game/src/*.js,
 * game/index.html and tools/*.mjs (this script excluded — its own map
 * names the old files). vendor/, main.ts and serve.ts are never read
 * or touched. Comments/prose mentioning an old filename are left
 * alone; only quoted relative module specifiers are rewritten.
 *
 * Gold-Jade Knot: the knot logic (findLacquerKnots, knotHitTest,
 * pathKnotHit, pathRidesKnot, KNOT_ZONE_R) lives inside the lacquer
 * lanes module and is entangled with laneBiasFor, so instead of
 * splitting it out this creates gold-jade-knot-bends-the-stone.js as
 * a pure re-export of exactly those symbols. Existing imports keep
 * working unchanged; new code may import the knot from its own name.
 */

import {
  existsSync, readFileSync, readdirSync, renameSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(root, 'game', 'src');
const dryRun = process.argv.includes('--dry-run');
const unknown = process.argv.slice(2).filter((arg) => arg !== '--dry-run');
if (unknown.length) {
  console.error(`RENAME_V7M0_ERROR unknown argument(s): ${unknown.join(' ')} (only --dry-run)`);
  process.exit(1);
}

// old basename -> new basename, all inside game/src/.
const RENAMES = [
  ['sweeping.js', 'sweeping-cuts-friction-and-curl.js'],
  ['lacquer-lanes.js', 'lacquer-lanes-remember-every-path.js'],
  // forecast.js is the 3-plan simulated forecast today; the name is
  // the spec's G4 example and F1 turns it into a real Monte-Carlo.
  ['forecast.js', 'landing-forecast-monte-carlo.js'],
  ['skip-ai.js', 'khoi-ai-reads-your-habits.js'],
  ['physics.js', 'physics-sim.js'],
  ['tournament.js', 'vietnam-tour-and-tet-cup.js'],
];

const KNOT_FILE = 'gold-jade-knot-bends-the-stone.js';
const KNOT_CONTENT = `/** Gold-Jade Knot: where a gold lane braids a jade lane the stone bends and glides (drag 0.78, curl 1.22). Knot detection and hit-tests live with the lacquer lanes that braid them; re-exported here under the knot's own name. */
export {
  KNOT_ZONE_R, findLacquerKnots, knotHitTest, pathKnotHit, pathRidesKnot,
} from './lacquer-lanes-remember-every-path.js';
`;

// ---- plan (validate everything before writing anything) ----
const errors = [];
const moves = []; // { from, to, oldName, newName } still to do
const done = []; // newName already in place
for (const [oldName, newName] of RENAMES) {
  const from = join(srcDir, oldName);
  const to = join(srcDir, newName);
  const hasOld = existsSync(from);
  const hasNew = existsSync(to);
  if (hasOld && hasNew) {
    errors.push(`both game/src/${oldName} and game/src/${newName} exist — refusing to guess which is current; merge/delete one, then re-run`);
  } else if (!hasOld && !hasNew) {
    errors.push(`missing game/src/${oldName} (and no game/src/${newName} either) — wrong checkout or a worker renamed it by hand`);
  } else if (hasOld) {
    moves.push({ from, to, oldName, newName });
  } else {
    done.push(newName);
  }
}

const knotPath = join(srcDir, KNOT_FILE);
let knotAction = 'create';
if (existsSync(knotPath)) {
  if (readFileSync(knotPath, 'utf8') === KNOT_CONTENT) knotAction = 'exists';
  else {
    knotAction = 'conflict';
    errors.push(`game/src/${KNOT_FILE} already exists with different content — refusing to overwrite it; keep it (then delete this check) or remove it and re-run`);
  }
}

// Files whose import strings get rewritten. Renamed modules are read
// under whichever name they currently have and written back under
// their final name, so a module importing another renamed module
// (e.g. the forecast importing the lanes) is fixed in the same pass.
const finalNameOf = new Map(RENAMES);
const scanFiles = []; // { readPath, writePath, label }
for (const name of readdirSync(srcDir).filter((n) => n.endsWith('.js')).sort()) {
  scanFiles.push({
    readPath: join(srcDir, name),
    writePath: join(srcDir, finalNameOf.get(name) || name),
    label: `game/src/${finalNameOf.get(name) || name}`,
  });
}
scanFiles.push({
  readPath: join(root, 'game', 'index.html'),
  writePath: join(root, 'game', 'index.html'),
  label: 'game/index.html',
});
for (const name of readdirSync(join(root, 'tools')).filter((n) => n.endsWith('.mjs')).sort()) {
  if (name === 'rename-v7m0.mjs') continue; // the map above names the old files
  scanFiles.push({
    readPath: join(root, 'tools', name),
    writePath: join(root, 'tools', name),
    label: `tools/${name}`,
  });
}

// Rewrite quoted relative specifiers ending in an old basename:
// './forecast.js', '../game/src/physics.js', extensionless './skip-ai'.
// The trailing quote in the pattern is what makes this idempotent:
// './physics-sim.js' never matches the 'physics' rule.
const specifierRules = RENAMES.map(([oldName, newName]) => {
  const base = oldName.replace(/\.js$/, '');
  return {
    oldName,
    newName,
    re: new RegExp(`(['"])(\\.{1,2}\\/(?:[^/'"]+\\/)*)${base}(?:\\.js)?\\1`, 'g'),
  };
});

const rewrites = []; // { writePath, label, before, after, hits }
for (const file of scanFiles) {
  let before;
  try {
    before = readFileSync(file.readPath, 'utf8');
  } catch (err) {
    errors.push(`cannot read ${file.label}: ${err.message}`);
    continue;
  }
  let after = before;
  let hits = 0;
  for (const rule of specifierRules) {
    after = after.replace(rule.re, (match, quote, prefix) => {
      hits += 1;
      return `${quote}${prefix}${rule.newName}${quote}`;
    });
  }
  if (after !== before) rewrites.push({ ...file, before, after, hits });
}

if (errors.length) {
  for (const error of errors) console.error(`RENAME_V7M0_ERROR ${error}`);
  console.error('RENAME_V7M0_ABORTED nothing written');
  process.exit(1);
}

// ---- report / apply ----
for (const name of done) console.log(`already renamed: game/src/${name}`);
for (const move of moves) {
  console.log(`${dryRun ? 'would rename' : 'rename'}: game/src/${move.oldName} -> game/src/${move.newName}`);
}
for (const rewrite of rewrites) {
  console.log(`${dryRun ? 'would rewrite' : 'rewrite'}: ${rewrite.label} (${rewrite.hits} import string${rewrite.hits === 1 ? '' : 's'})`);
}
console.log(knotAction === 'create'
  ? `${dryRun ? 'would create' : 'create'}: game/src/${KNOT_FILE} (re-export of the knot symbols)`
  : `already present: game/src/${KNOT_FILE}`);

if (dryRun) {
  console.log('RENAME_V7M0_DRY_RUN nothing written');
  process.exit(0);
}

for (const move of moves) renameSync(move.from, move.to);
for (const rewrite of rewrites) writeFileSync(rewrite.writePath, rewrite.after);
if (knotAction === 'create') writeFileSync(knotPath, KNOT_CONTENT);

// ---- verify from the destination, fail loudly on any residue ----
const residue = [];
for (const [, newName] of RENAMES) {
  if (!existsSync(join(srcDir, newName))) residue.push(`game/src/${newName} missing after rename`);
}
for (const [oldName] of RENAMES) {
  if (existsSync(join(srcDir, oldName))) residue.push(`game/src/${oldName} still exists after rename`);
}
if (!existsSync(knotPath)) residue.push(`game/src/${KNOT_FILE} missing after create`);
for (const file of scanFiles) {
  const text = readFileSync(file.writePath, 'utf8');
  for (const rule of specifierRules) {
    rule.re.lastIndex = 0;
    if (rule.re.test(text)) residue.push(`${file.label} still imports ${rule.oldName}`);
  }
}
if (residue.length) {
  for (const problem of residue) console.error(`RENAME_V7M0_ERROR ${problem}`);
  process.exit(1);
}
console.log(`RENAME_V7M0_OK ${moves.length} renamed, ${done.length} already renamed, ${rewrites.length} file(s) rewritten`);
