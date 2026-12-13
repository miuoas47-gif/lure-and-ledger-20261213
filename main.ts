// Lure & Ledger — entrypoint for make.fun's "Make the best fishing game" bounty.
// Node 22, standard library only. The playable game is the static site in game/
// (index.html + style.css + game.js, no network requests, no dependencies).
// This program hands it in: it copies game/ and screenshots/ from beside this
// file into the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR
// elsewhere) and writes dossier.json there with buildDossier from the kit's
// vendored library, unchanged, under the competition's caps. Deterministic:
// the same repository always produces byte-identical output.
//
// Play it locally:  python3 -m http.server -d game 8080   (then open the page)
// Hand it in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The competition's caps: dossier text 160 KiB, at most 4 screenshots of at
// most 256 KiB each, game/ at most 993 entries and 48 MiB, paths <= 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Lure & Ledger: wrote game/, screenshots/ and dossier.json to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}
