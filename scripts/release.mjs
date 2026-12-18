// Pubblica una nuova versione: aumenta il numero, costruisce l'APK e lo mette tra le "release" di
// GitHub, da cui l'app lo scarica da sola (finestra "Nuova versione disponibile").
//
// Uso:   npm run release -- patch        (0.2.0 → 0.2.1)
//        npm run release -- minor        (0.2.0 → 0.3.0)
//        npm run release -- major        (0.2.0 → 1.0.0)
//        npm run release -- 1.4.2        (versione esatta)
//        npm run release -- patch --notes "Testo delle novità"
//
// Le novità si scrivono in CHANGELOG.md sotto "## Prossima versione" (una voce per riga, con "- ");
// sono quelle che l'utente legge nella finestra di aggiornamento. Con --notes si usano al loro posto.
// Prima di partire servono: tutto salvato con git (nessuna modifica in sospeso), `gh` con il login fatto.

import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = process.cwd();
const sh = (cmd, opts = {}) => execSync(cmd, { cwd: root, stdio: 'inherit', ...opts });
const out = (cmd) => execSync(cmd, { cwd: root, encoding: 'utf8' }).trim();
const fail = (msg) => { console.error(`\n✗ ${msg}\n`); process.exit(1); };

const args = process.argv.slice(2);
const bump = args[0];
const nIdx = args.indexOf('--notes');
const notesArg = nIdx >= 0 ? args[nIdx + 1] : null;
if (!bump) fail('Indica patch, minor, major oppure una versione (es. 1.4.2).');

const pkgPath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const [maj, min, pat] = pkg.version.split('.').map(Number);
let next;
if (bump === 'patch') next = `${maj}.${min}.${pat + 1}`;
else if (bump === 'minor') next = `${maj}.${min + 1}.0`;
else if (bump === 'major') next = `${maj + 1}.0.0`;
else if (/^\d+\.\d+\.\d+$/.test(bump)) next = bump;
else fail(`"${bump}" non è patch, minor, major né una versione tipo 1.4.2.`);
const tag = `v${next}`;
const [nM, nm, np] = next.split('.').map(Number);
const [oM, om, op] = [maj, min, pat];
if (nM * 10000 + nm * 100 + np <= oM * 10000 + om * 100 + op) fail(`La nuova versione ${next} deve essere più alta di ${pkg.version}.`);

// stato del repository e di GitHub
if (out('git status --porcelain')) fail('Ci sono modifiche non salvate: fai prima un commit (git add -A && git commit).');
try { out('gh auth status'); } catch { fail('GitHub CLI non collegato: esegui "gh auth login".'); }
const branch = out('git rev-parse --abbrev-ref HEAD');
if (out(`git tag -l ${tag}`)) fail(`Il tag ${tag} esiste già.`);

// novità
const changelogPath = join(root, 'CHANGELOG.md');
const changelog = readFileSync(changelogPath, 'utf8');
const HEAD = '## Prossima versione';
const hi = changelog.indexOf(HEAD);
if (hi < 0) fail(`CHANGELOG.md deve avere la sezione "${HEAD}".`);
const afterHead = changelog.slice(hi + HEAD.length);
const nextSec = afterHead.search(/\n## /);
const sectionBody = (nextSec < 0 ? afterHead : afterHead.slice(0, nextSec)).trim();
const notes = (notesArg ?? sectionBody).trim();
if (!notes) fail('Scrivi le novità in CHANGELOG.md sotto "## Prossima versione" (oppure usa --notes "...").');

// controlli: tipi e test
console.log('\n▶ Controlli (tipi e test)');
sh('npx tsc -b');
sh('npx vitest run src');

// numero di versione, changelog
pkg.version = next;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
try {
  const lockPath = join(root, 'package-lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  lock.version = next;
  if (lock.packages?.['']) lock.packages[''].version = next;
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
} catch { /* niente package-lock */ }
const date = new Date().toISOString().slice(0, 10);
const rest = nextSec < 0 ? '' : afterHead.slice(nextSec);
const body = notesArg ? `\n\n${notes}\n` : `\n\n${sectionBody}\n`;
writeFileSync(changelogPath, `${changelog.slice(0, hi)}${HEAD}\n\n## ${next} — ${date}${body}${rest}`);

// APK
console.log('\n▶ Costruisco l\'APK');
sh('node scripts/build-apk.mjs');
mkdirSync(join(root, 'release'), { recursive: true });
const apk = join(root, 'release', `Gomitolo-${tag}.apk`);
copyFileSync(join(root, 'Gomitolo-debug.apk'), apk);
const sha = createHash('sha256').update(readFileSync(apk)).digest('hex');
console.log(`SHA-256: ${sha}`);

// git: commit, tag, push
console.log('\n▶ Salvo su GitHub');
sh('git add -A');
execFileSync('git', ['commit', '-m', `Versione ${next}`], { cwd: root, stdio: 'inherit' });
sh(`git tag -a ${tag} -m "Gomitolo ${next}"`);
sh(`git push origin ${branch}`);
sh(`git push origin ${tag}`);

// release con l'APK allegato
const notesFile = join(root, 'release', `note-${tag}.md`);
// solo le novità: sono il testo che l'utente legge nella finestra di aggiornamento dell'app
// (l'impronta SHA-256 la mostra già GitHub accanto al file)
writeFileSync(notesFile, `${notes}\n`);
execFileSync('gh', ['release', 'create', tag, apk, '--title', `Gomitolo ${next}`, '--notes-file', notesFile, '--latest'], { cwd: root, stdio: 'inherit' });

console.log(`\n✓ Versione ${next} pubblicata. Chi ha l'app la vedrà alla prossima apertura.\n`);
