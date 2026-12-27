// Compares our own arithmetic with what the game answered (see Truth.java).
import { readFileSync } from 'node:fs';
import { biomeMap } from '../../src/biomes.ts';
import { candidateChunk, passesFrequency } from '../../src/seed.ts';
import { STRUCTURE_SETS } from '../../src/structure-sets.ts';

const DIMENSIONS = { overworld: 'overworld', nether: 'the_nether', end: 'the_end' };

/** `sets` says which of our structures each of the game's sets is. Returns what was compared and what did not match. */
export function verify(answers, version, sets) {
  const checks = {};
  const check = (name, right, wrong) => {
    const c = (checks[name] ??= { right: 0, total: 0, examples: [] });
    c.total++;
    if (right) c.right++;
    else if (c.examples.length < 3) c.examples.push(wrong());
  };
  for (const line of answers.split('\n')) {
    const [what, seed, ...rest] = line.split(' ');
    if (what === 'biome') {
      const [dimension, x, z, biome] = rest;
      const map = biomeMap(BigInt(seed), DIMENSIONS[dimension], version);
      const ours = map?.names[map.at(Number(x), Number(z))];
      check(`biomes ${dimension}`, ours === biome, () => `${x} ${z}: ${ours}, y es ${biome}`);
    } else if (what === 'structure') {
      const [set, chunkX, chunkZ, x, z, passes] = rest;
      for (const id of sets[set] ?? []) {
        const s = STRUCTURE_SETS[id];
        const c = candidateChunk(s, BigInt(seed), Math.floor(chunkX / s.spacing), Math.floor(chunkZ / s.spacing));
        const right = c.x === Number(x) && c.z === Number(z) && String(passesFrequency(s, BigInt(seed), c.x, c.z)) === passes;
        check('structures', right, () => `${id} en ${c.x} ${c.z}, y es ${x} ${z} ${passes}`);
      }
    }
  }
  return checks;
}

if (process.argv[1] === import.meta.filename) {
  const { answers, version, sets } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  console.log(JSON.stringify(verify(answers, version, sets)));
}
