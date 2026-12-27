// Made by scripts/minecraft: what Minecraft has added and nobody has described by hand yet. Do not edit: once something
// has its own entry in the catalogues, it leaves this file by itself.
import type { FindInfo } from './finds.ts';
import type { StructureInfo } from './structures.ts';

export const NEW_FINDS = {} satisfies Record<string, FindInfo>;

export const NEW_STRUCTURES = {} satisfies Record<string, StructureInfo>;

export const NEW_BIOMES: Record<string, [colour: string, es: string, en: string]> = {};
