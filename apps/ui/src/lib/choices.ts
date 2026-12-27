import { BIOME_IDS, FINDS, type FindId, STRUCTURES, type StructureId, biomeName } from '@minelens/core';
import type { Choice } from '../Combo.svelte';
import { getLang, tx } from './i18n.svelte.ts';

const sorted = (list: Choice[]) => list.sort((a, b) => a.name.localeCompare(b.name, getLang()));
const both = (name: { es: string; en: string }) => `${name.es} ${name.en}`;

export const structureChoices = (): Choice[] =>
  sorted((Object.keys(STRUCTURES) as StructureId[]).map((id) => ({ value: id, name: tx(STRUCTURES[id].name), also: `${both(STRUCTURES[id].name)} ${id}` })));

export const biomeChoices = (): Choice[] =>
  sorted(BIOME_IDS.map((id) => ({ value: id, name: biomeName(id, getLang()), also: `${biomeName(id, 'es')} ${biomeName(id, 'en')} ${id}` })));

export const findChoices = (): Choice[] =>
  sorted((Object.keys(FINDS) as FindId[]).map((id) => ({ value: id, name: tx(FINDS[id].name), also: `${both(FINDS[id].name)} ${id}` })));
