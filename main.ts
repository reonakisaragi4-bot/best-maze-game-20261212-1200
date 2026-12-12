// Lanterndeep — entrypoint for make.fun (Node 22, standard library only).
//
// The game is the static files under game/ (index.html plus its ES modules
// and stylesheet, no libraries, no network requests). This program hands the
// entry in: it copies game/ and screenshots/ from beside this file into the
// output directory and writes dossier.json there with the vendored make.fun
// library, exactly as the kit's starter does.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program writes only into the output directory, never into its own
// repository, and never removes anything: the grader runs it twice against
// a read-only repository and both runs must write the same bytes.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, from the kit's reference gate: only text_max_bytes
// shapes the dossier's bytes; the rest refuse an entry the scorer would
// refuse. Caps re-verified against this kit's reference gate before submit.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list them all so one local
  // run names every problem before the entry is submitted.
  console.error(listRefusals(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting ----
// Walks the handed-in tree the same way buildDossier does and lists every
// cap or rule a file breaks.

interface FoundFile {
  path: string;
  bytes: number;
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function walkDir(path: string, shown: string, found: string[]): FoundFile[] {
  let entries;
  try {
    entries = readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${shown} cannot be read`);
    return [];
  }
  const files: FoundFile[] = [];
  for (const entry of entries) {
    const child = join(path, entry.name);
    const childShown = `${shown}/${entry.name}`;
    if (entry.isDirectory()) files.push(...walkDir(child, childShown, found));
    else if (entry.isFile()) files.push({ path: childShown, bytes: lstatSync(child).size });
    else found.push(`dossier: ${childShown} is not a plain file`);
  }
  return files;
}

function listRefusals(outDir: string, caps: DossierCaps, first: DossierError): string {
  const found: string[] = [`dossier: ${first.message}`];
  const gameFiles = walkDir(join(outDir, 'game'), 'game', found);
  const shotFiles = isDir(join(outDir, 'screenshots'))
    ? walkDir(join(outDir, 'screenshots'), 'screenshots', found)
    : [];
  const capFiles = caps.game_max_files ?? Infinity;
  const capBytes = caps.game_max_bytes ?? Infinity;
  if (gameFiles.length > capFiles) {
    found.push(`game_files: ${gameFiles.length} files, over the cap of ${capFiles}`);
  }
  const gameBytes = gameFiles.reduce((sum, file) => sum + file.bytes, 0);
  if (gameBytes > capBytes) {
    found.push(`game_files: ${gameBytes} bytes, over the cap of ${capBytes}`);
  }
  const shotCap = caps.screenshots?.max ?? Infinity;
  if (shotFiles.length > shotCap) {
    found.push(`screenshots: ${shotFiles.length} files, over the cap of ${shotCap}`);
  }
  const shotByteCap = caps.screenshots?.max_bytes ?? Infinity;
  for (const shot of shotFiles) {
    if (shot.bytes > shotByteCap) {
      found.push(`screenshots: ${shot.path} is ${shot.bytes} bytes, over ${shotByteCap}`);
    }
  }
  const index = gameFiles.find((file) => file.path === 'game/index.html');
  if (!index) found.push('game_files: game/index.html is missing');
  return found.join('\n');
}
