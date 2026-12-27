// Brings the repository up to a version of Minecraft: tables, names, new content. Then it asks the game itself whether
// our arithmetic still gives the same answers, because publishing a wrong map would be worse than publishing none.
//
//   node update.mjs [version]      The robot runs it every day (.github/workflows/minecraft.yml). Needs Java and unzip.
//
// Leaves a report for a person in $REPORT, and says in $GITHUB_OUTPUT whether it is safe to publish.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contents, describe, fingerprints, writeContent } from './catalogue.mjs';
import { ask, release, unpack } from './mojang.mjs';
import { STRUCTURE_TAGS, writeBiomes, writeStructures } from './worldgen.mjs';

const SRC = path.join(import.meta.dirname, '../../src');
const STATE = path.join(import.meta.dirname, '../../data/minecraft.json');
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/java') : 'java';
const number = (v) => v.split('.').reduce((n, part, i) => n + parseInt(part, 10) / 1000 ** i, 0);
const minor = (v) => v.split('.').slice(0, 2).join('.');
/** Out of a thousand places, how many may differ: far out, the game rounds in ways that nobody will ever notice. */
const TOLERANCE = 0.002;

const details = await release(process.argv[2]);
const version = details.id;
const work = process.env.WORK_DIR ?? path.join(os.tmpdir(), `minecraft-${version}`);
console.log(`Minecraft ${version} en ${work}`);
const files = await unpack(details, work, java);

const state = JSON.parse(readFileSync(STATE, 'utf8'));
// The first time, everything the game has is taken as already gone over.
state.base ??= contents(files);

const { BIOME_TABLES } = await import('../../src/biome-tables.ts');
const { VERSIONS } = await import('../../src/versions.ts');
const { FINDS } = await import('../../src/finds.ts');
const { STRUCTURES } = await import('../../src/structures.ts');
const { BIOME_IDS } = await import('../../src/biome-names.ts');
const old = await import('../../src/new-content.ts');
const byHand = (all, added) => Object.keys(all).filter((id) => !Object.hasOwn(added, id));

/** What is new counts from 26.5, even if the robot only gets to see 26.5.1. */
const since = Object.hasOwn(BIOME_TABLES, minor(version)) ? version : minor(version);
const content = await describe(since, files, state.base, {
  finds: byHand(FINDS, old.NEW_FINDS),
  structures: byHand(STRUCTURES, old.NEW_STRUCTURES),
  biomes: BIOME_IDS.filter((id) => !Object.hasOwn(old.NEW_BIOMES, id)),
});
writeContent(content);
const newTables = writeBiomes(since, files.out, BIOME_TABLES);
writeStructures(files.out, content.added);
const versions = [version, ...VERSIONS.filter((v) => minor(v) !== minor(version))].sort((a, b) => number(b) - number(a));
writeFileSync(
  path.join(SRC, 'versions.ts'),
  `// Made by scripts/minecraft. The latest of each version that has been checked against the game, newest first.\nexport const VERSIONS = [${versions.map((v) => `'${v}'`).join(', ')}];\n`,
);

const now = fingerprints(files);
const before = state.last;
const same = (what) => !before || before[what] === now[what];

// In a new process, because this one has already loaded the old tables.
const answers = ask(work, java);
let checks = null;
if (answers) {
  const sets = {};
  for (const [id, [set]] of Object.entries(STRUCTURE_TAGS)) (sets[set] ??= []).push(id);
  for (const { id, set } of content.added) (sets[set] ??= []).push(id);
  const file = path.join(work, 'answers.json');
  writeFileSync(file, JSON.stringify({ answers, version, sets }));
  checks = JSON.parse(execFileSync(process.execPath, [path.join(import.meta.dirname, 'verify.mjs'), file], { encoding: 'utf8', maxBuffer: 2 ** 26 }));
}
const kinds = ['biomes overworld', 'biomes nether', 'biomes end', 'structures'];
const passes = (k) => checks?.[k]?.total > 100 && checks[k].right >= checks[k].total * (1 - TOLERANCE);
const verified = kinds.every(passes);
// If it cannot be asked, the data that decides it being the same as in the last version that was checked will do.
const publish = verified || (!answers && Boolean(before) && same('worldgen') && !newTables);

const added = [
  ...Object.entries(content.finds).map(([id, f]) => [`${f.kind === 'ore' ? 'Mineral' : 'Mob'} **${f.name.es}** (\`${id}\`)`, 'descripción para la IA en `finds.ts`']),
  ...Object.entries(content.biomes).map(([id, b]) => [`Bioma **${b[1]}** (\`${id}\`)`, 'revisar el color en `biome-names.ts`']),
  ...Object.entries(content.structures).map(([id]) => [`Estructura \`${id}\``, 'nombre en español, dibujo y descripción para la IA en `structures.ts`']),
];
const notes = [
  !same('font') && 'La letra del juego ha cambiado: puede que ya no se lean las coordenadas. Hay que rehacer `font.ts`.',
  !same('f3') && 'Han cambiado textos de la pantalla de F3. Haz una captura con F3 abierto en esta versión y comprueba que salen las coordenadas.',
  newTables && 'Los biomas se reparten de otra forma, y ya hay tabla nueva.',
].filter(Boolean);
const report = [
  publish
    ? `Minecraft ${version} ya está en MineLens.`
    : `**No se ha publicado nada.** Los cálculos de MineLens no se han podido confirmar en Minecraft ${version}, y un mapa equivocado sería peor que ninguno.`,
  '',
  '### Comprobación con el propio juego',
  ...(checks
    ? kinds.map((k) => `- ${passes(k) ? '✅' : '❌'} ${k}: ${checks[k]?.right ?? 0} de ${checks[k]?.total ?? 0}${passes(k) ? '' : ` (${(checks[k]?.examples ?? []).join('; ')})`}`)
    : [`- ⚠️ No se le ha podido preguntar: habrá que adaptar \`Truth.java\`. Los datos de los que depende el mapa ${same('worldgen') ? 'no han cambiado' : 'han cambiado'}.`]),
  ...(added.length ? ['', '### Añadido solo, y qué falta por hacer a mano', ...added.map(([what, left]) => `- [ ] ${what}: ${left}`)] : []),
  ...(notes.length ? ['', '### Para revisar', ...notes.map((n) => `- [ ] ${n}`)] : []),
  '',
].join('\n');

state.last = { version, ...now };
writeFileSync(STATE, `${JSON.stringify(state, null, 1)}\n`);
if (process.env.REPORT) writeFileSync(process.env.REPORT, report);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\npublish=${publish}\nattention=${!publish || added.length + notes.length > 0}\n`);
console.log(report);
