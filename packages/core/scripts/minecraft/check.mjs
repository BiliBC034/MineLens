// Is there a release of Minecraft that we do not know yet? Says so in $GITHUB_OUTPUT, with the Java it needs.
import { appendFileSync } from 'node:fs';
import { VERSIONS } from '../../src/versions.ts';
import { release } from './mojang.mjs';

const { id, javaVersion } = await release(process.env.VERSION);
const fresh = Boolean(process.env.VERSION) || !VERSIONS.includes(id);
console.log(fresh ? `Toca ponerse al día con la ${id}.` : `Nada nuevo: la última es la ${id}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `new=${fresh}\nversion=${id}\njava=${javaVersion.majorVersion}\n`);
