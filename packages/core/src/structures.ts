import { NEW_STRUCTURES } from './new-content.ts';

export type Lang = 'es' | 'en';
export type Text = Record<Lang, string>;

export interface StructureInfo {
  name: Text;
  dimension: 'overworld' | 'the_nether' | 'the_end' | 'any';
  /** First version that has it, when it is newer than the oldest one we care about. */
  since?: string;
  /** What the model reads: how it looks, not what it is for. Without it the model is not asked about it. */
  prompt?: string;
  /** 16×16 pixel art: `colour x y w h`, painted in order. */
  icon: string[];
}

/** Everything a shot can be filed under. Names follow the game's own ids where it has one. */
export const STRUCTURES = {
  ...NEW_STRUCTURES,
  village: {
    name: { es: 'Aldea', en: 'Village' },
    dimension: 'overworld',
    prompt: 'village: several small houses with farms, paths and villagers',
    icon: ['8a5a32 2 7 12 8', 'b98350 3 8 10 7', '6d3f22 1 6 14 2', '6d3f22 3 4 10 2', '6d3f22 5 2 6 2', '4a2b17 7 10 3 5', '9fd8f0 4 9 2 2', '9fd8f0 11 9 2 2'],
  },
  abandoned_camp: {
    name: { es: 'Campamento abandonado', en: 'Abandoned camp' },
    dimension: 'overworld',
    since: '26.3',
    prompt: 'abandoned camp: a small tent with a campfire and a few barrels, nobody around',
    icon: ['5f8f4a 0 13 16 3', 'd9cdb0 7 2 2 2', 'd9cdb0 5 4 6 3', 'c3b48f 4 7 8 3', 'd9cdb0 3 10 10 3', '3c2f22 7 7 2 6', 'e8862e 13 11 2 2', '7a4b28 12 13 4 1'],
  },
  pillager_outpost: {
    name: { es: 'Puesto de saqueadores', en: 'Pillager outpost' },
    dimension: 'overworld',
    prompt: 'pillager outpost: one tall dark wooden watchtower with an open top floor',
    icon: ['4a3422 4 6 2 10', '4a3422 10 6 2 10', '7c5a39 5 8 6 8', '3a2818 3 5 10 2', '7c5a39 4 2 8 3', '3a2818 5 1 6 1', '1e140c 6 3 1 2', '1e140c 9 3 1 2', 'e6e6e6 12 1 3 4', '6a6a78 13 2 1 2'],
  },
  desert_pyramid: {
    name: { es: 'Templo del desierto', en: 'Desert pyramid' },
    dimension: 'overworld',
    prompt: 'desert pyramid: a sandstone pyramid with two towers and orange marks',
    icon: ['e5d6a0 7 2 2 2', 'e5d6a0 5 4 6 3', 'd8c486 3 7 10 3', 'c9b273 1 10 14 5', 'd9772b 7 5 2 2', '5a4a26 6 11 4 4', 'd9772b 3 11 1 3', 'd9772b 12 11 1 3'],
  },
  jungle_pyramid: {
    name: { es: 'Templo de la jungla', en: 'Jungle temple' },
    dimension: 'overworld',
    prompt: 'jungle temple: a mossy cobblestone temple among jungle trees and vines',
    icon: ['6f7a68 5 2 6 3', '7d8a74 3 5 10 4', '6f7a68 1 9 14 6', '4f8a3a 3 5 2 2', '4f8a3a 9 2 2 4', '4f8a3a 1 9 3 3', '4f8a3a 12 11 2 4', '262b24 6 10 4 5'],
  },
  igloo: {
    name: { es: 'Iglú', en: 'Igloo' },
    dimension: 'overworld',
    prompt: 'igloo: a small round white dome made of snow blocks',
    icon: ['f4fbff 5 3 6 2', 'f4fbff 3 5 10 3', 'e2f1fa 2 8 12 6', 'b9d9ea 2 13 12 1', '3b5a6c 6 9 4 5', 'b9d9ea 4 7 3 1', 'b9d9ea 10 9 3 1'],
  },
  swamp_hut: {
    name: { es: 'Cabaña de bruja', en: 'Witch hut' },
    dimension: 'overworld',
    prompt: 'witch hut: one tiny wooden hut standing on stilts in a swamp',
    icon: ['5b3d1f 3 9 2 7', '5b3d1f 11 9 2 7', '8a6136 3 5 10 6', '4b3118 2 3 12 2', '4b3118 4 2 8 1', '241608 6 6 3 5', 'b7413a 10 7 2 2', '4c7a3a 0 14 16 2'],
  },
  mansion: {
    name: { es: 'Mansión del bosque', en: 'Woodland mansion' },
    dimension: 'overworld',
    prompt: 'woodland mansion: a huge three-storey dark oak and white stone mansion in a dark forest',
    icon: ['3d2814 1 4 14 2', '3d2814 3 2 10 2', 'cfc9bb 2 6 12 9', '3d2814 2 6 1 9', '3d2814 13 6 1 9', '3d2814 2 10 12 1', '9fd8f0 4 7 2 2', '9fd8f0 10 7 2 2', '9fd8f0 4 12 2 2', '9fd8f0 10 12 2 2', '3d2814 7 11 2 4'],
  },
  monument: {
    name: { es: 'Monumento oceánico', en: 'Ocean monument' },
    dimension: 'overworld',
    prompt: 'ocean monument: a big blue-green prismarine temple under water',
    icon: ['1f4f7a 0 0 16 16', '6fb5a3 7 2 2 3', '5a9c8d 5 5 6 3', '6fb5a3 2 8 12 3', '5a9c8d 1 11 4 5', '5a9c8d 11 11 4 5', '5a9c8d 6 11 4 5', 'd9f4e8 7 6 2 1', '12324f 7 12 2 4'],
  },
  ocean_ruin: {
    name: { es: 'Ruinas oceánicas', en: 'Ocean ruins' },
    dimension: 'overworld',
    prompt: 'ocean ruins: broken stone or sandstone walls on the sea floor under water',
    icon: ['1f4f7a 0 0 16 16', 'c9b273 0 14 16 2', '8b9494 2 6 2 8', '8b9494 4 8 2 6', '8b9494 10 4 2 10', '8b9494 12 9 2 5', '6e7777 6 12 4 2', '4f8a3a 7 9 1 3'],
  },
  shipwreck: {
    name: { es: 'Naufragio', en: 'Shipwreck' },
    dimension: 'overworld',
    prompt: 'shipwreck: a broken wooden ship under water or on a beach',
    icon: ['2a6190 0 11 16 5', '6b4526 2 9 12 3', '55361d 3 12 10 2', '8a5a32 1 8 14 1', '55361d 7 1 1 8', 'e4ddc8 8 2 4 5', 'c9c0a6 9 6 2 2'],
  },
  buried_treasure: {
    name: { es: 'Tesoro enterrado', en: 'Buried treasure' },
    dimension: 'overworld',
    prompt: 'buried treasure: one chest dug out of beach sand',
    icon: ['dccf9a 0 0 16 16', 'b83327 3 3 2 2', 'b83327 5 5 2 2', 'b83327 7 7 2 2', 'b83327 9 9 2 2', 'b83327 11 11 2 2', 'b83327 11 3 2 2', 'b83327 9 5 2 2', 'b83327 5 9 2 2', 'b83327 3 11 2 2'],
  },
  ruined_portal: {
    name: { es: 'Portal en ruinas', en: 'Ruined portal' },
    dimension: 'any',
    prompt: 'ruined portal: a broken incomplete obsidian frame with netherrack, magma and gold blocks around it',
    icon: ['7a2b26 0 13 16 3', '1b1026 3 5 2 9', '1b1026 11 2 2 12', '1b1026 7 2 4 2', '1b1026 5 12 6 2', '49307a 3 8 1 1', '49307a 12 5 1 2', 'f2c53d 1 11 2 2', 'e8862e 13 12 2 1'],
  },
  stronghold: {
    name: { es: 'Fortaleza (stronghold)', en: 'Stronghold' },
    dimension: 'overworld',
    prompt: 'stronghold: underground stone brick corridors, iron bars or a library',
    icon: ['7a7a7a 0 0 16 16', '666666 0 5 16 1', '666666 0 11 16 1', '666666 4 0 1 5', '666666 11 0 1 5', '666666 2 12 1 4', '666666 13 12 1 4', '17171b 4 5 8 11', '17171b 5 3 6 2', '3fae7a 6 8 4 3', '0e5b45 7 9 2 1'],
  },
  end_portal: {
    name: { es: 'Portal del End', en: 'End portal' },
    dimension: 'overworld',
    prompt: 'end portal: a flat ring of green and beige frame blocks, sometimes with eyes, over lava or a starry black surface',
    icon: ['d9dca0 2 2 12 12', '5f8f72 2 2 12 2', '5f8f72 2 12 12 2', '5f8f72 2 2 2 12', '5f8f72 12 2 2 12', '0b0d1a 4 4 8 8', '58c7a8 5 6 1 1', 'b7a7e8 8 5 1 1', '58c7a8 10 9 1 1', 'b7a7e8 6 10 1 1'],
  },
  mineshaft: {
    name: { es: 'Mina abandonada', en: 'Mineshaft' },
    dimension: 'overworld',
    prompt: 'mineshaft: tunnels held up by wooden planks and fences, with rails and cobwebs',
    icon: ['5d5d5d 0 0 16 16', '221d19 3 4 10 12', '8a5a32 2 3 2 13', '8a5a32 12 3 2 13', 'a87445 1 2 14 2', 'b9b9b9 6 9 1 7', 'b9b9b9 9 9 1 7', '6b4526 5 11 6 1', '6b4526 5 14 6 1'],
  },
  ancient_city: {
    name: { es: 'Ciudad antigua', en: 'Ancient city' },
    dimension: 'overworld',
    since: '1.19',
    prompt: 'ancient city: dark deepslate ruins with sculk and blue soul lanterns, deep underground',
    icon: ['14181f 0 0 16 16', '39414d 2 3 12 2', '39414d 2 3 3 11', '39414d 11 3 3 11', '0c5a66 0 13 16 3', '29c4d6 3 14 1 1', '29c4d6 9 14 1 1', '29c4d6 13 13 1 1', '7de9f2 7 6 2 3', '39414d 7 5 2 1'],
  },
  trial_chambers: {
    name: { es: 'Cámara de desafíos', en: 'Trial chambers' },
    dimension: 'overworld',
    since: '1.21',
    prompt: 'trial chambers: underground rooms of orange and green copper and tuff bricks',
    icon: ['5f6660 0 0 16 16', 'c56f4b 1 1 14 3', '5fa58a 1 12 14 3', 'c56f4b 1 4 3 8', '5fa58a 12 4 3 8', '23262a 4 4 8 8', 'f2a53d 6 6 4 4', '7a3a22 7 7 2 2'],
  },
  trail_ruins: {
    name: { es: 'Ruinas del sendero', en: 'Trail ruins' },
    dimension: 'overworld',
    since: '1.20',
    prompt: 'trail ruins: buried terracotta and brick walls being dug out of dirt and gravel',
    icon: ['7a5636 0 0 16 16', '6aa04a 0 0 16 3', '8f8a86 0 8 5 3', 'c4693d 4 5 8 2', '4f7fb0 4 7 2 6', 'c4693d 10 7 2 6', 'd8b04a 6 11 4 2', '8f8a86 12 12 4 2'],
  },
  dungeon: {
    name: { es: 'Mazmorra con generador', en: 'Monster spawner room' },
    dimension: 'overworld',
    prompt: 'dungeon: a small mossy cobblestone room with a cage-like monster spawner',
    icon: ['5b6659 0 0 16 16', '46513f 0 0 6 4', '46513f 11 9 5 7', '1a2530 3 3 10 10', '33475a 3 3 10 1', '33475a 3 12 10 1', '33475a 3 3 1 10', '33475a 12 3 1 10', '33475a 6 3 1 10', '33475a 9 3 1 10', 'f28a2e 7 7 2 3'],
  },
  geode: {
    name: { es: 'Geoda de amatista', en: 'Amethyst geode' },
    dimension: 'overworld',
    prompt: 'amethyst geode: a hollow sphere of purple crystals',
    icon: ['4b4b52 4 1 8 14', '4b4b52 1 4 14 8', 'e6e2da 4 2 8 12', 'e6e2da 2 4 12 8', '7b4fc0 4 4 8 8', '3b2068 5 5 6 6', 'c9a4f7 5 8 1 3', 'c9a4f7 9 5 1 3', 'e9d6ff 7 7 2 2'],
  },
  desert_well: {
    name: { es: 'Pozo del desierto', en: 'Desert well' },
    dimension: 'overworld',
    prompt: 'desert well: a tiny sandstone well with four pillars and water, alone in the desert',
    icon: ['e5d6a0 0 13 16 3', 'c9b273 2 10 12 4', '3b78c9 4 11 8 2', 'b59d5e 3 4 2 7', 'b59d5e 11 4 2 7', 'd8c486 2 2 12 2', 'd8c486 5 1 6 1'],
  },
  nether_portal: {
    name: { es: 'Portal al Nether', en: 'Nether portal' },
    dimension: 'any',
    prompt: 'nether portal: a complete obsidian frame filled with glowing purple, or a purple swirl over the whole screen',
    icon: ['1b1026 2 0 12 16', '2d1b45 3 1 1 3', '2d1b45 12 9 1 4', '7d2fd0 5 3 6 10', 'a85cf0 6 4 2 3', 'c98bff 8 7 2 2', '5a1aa8 5 9 2 3', 'a85cf0 9 11 1 2'],
  },
  fortress: {
    name: { es: 'Fortaleza del Nether', en: 'Nether fortress' },
    dimension: 'the_nether',
    prompt: 'nether fortress: long dark red nether brick bridges and pillars',
    icon: ['e2591c 0 13 16 3', '3a1118 0 5 16 3', '4f1a22 0 3 2 2', '4f1a22 4 3 2 2', '4f1a22 8 3 2 2', '4f1a22 12 3 2 2', '2a0b11 2 8 3 6', '2a0b11 11 8 3 6', '6b2630 0 5 16 1'],
  },
  bastion_remnant: {
    name: { es: 'Bastión en ruinas', en: 'Bastion remnant' },
    dimension: 'the_nether',
    prompt: 'bastion: a huge black stone castle with gold blocks and piglins',
    icon: ['7a2b26 0 14 16 2', '26222b 2 3 12 12', '3a3542 2 1 3 2', '3a3542 7 1 2 2', '3a3542 11 1 3 2', '3a3542 2 7 12 1', 'f2c53d 6 9 4 3', 'fbe48a 6 9 2 1', '141118 7 12 2 3'],
  },
  nether_fossil: {
    name: { es: 'Fósil del Nether', en: 'Nether fossil' },
    dimension: 'the_nether',
    prompt: 'nether fossil: white bone ribs sticking out of soul sand',
    icon: ['4b392e 0 12 16 4', 'e8e2cf 2 4 2 9', 'e8e2cf 6 2 2 11', 'e8e2cf 10 3 2 10', 'e8e2cf 3 3 4 1', 'cfc7ae 1 11 13 1', '49c8d8 13 9 2 3'],
  },
  end_city: {
    name: { es: 'Ciudad del End', en: 'End city' },
    dimension: 'the_end',
    prompt: 'end city: tall purple and pale yellow towers in the End, sometimes with a flying ship',
    icon: ['12101a 0 0 16 16', 'dfe0a4 0 13 16 3', 'a679a8 6 5 4 9', 'c79bc9 5 3 6 3', 'e9e6b4 4 2 8 1', 'e9e6b4 5 9 6 1', '4a2f55 7 6 2 2', 'a679a8 12 6 3 2', 'c79bc9 11 5 5 1', 'ffffff 2 3 1 1', 'ffffff 13 11 1 1'],
  },
} satisfies Record<string, StructureInfo>;

export type StructureId = keyof typeof STRUCTURES;

export const isStructure = (id: string | undefined): id is StructureId => id !== undefined && Object.hasOwn(STRUCTURES, id);

const number = (version: string) => version.split('.').reduce((n, part, i) => n + (parseInt(part, 10) || 0) / 1000 ** i, 0);

/** The options worth asking about, given what is known: all of them when nothing is. */
export function possibleStructures(dimension?: string, version?: string): StructureId[] {
  return (Object.keys(STRUCTURES) as StructureId[]).filter((id) => {
    const { dimension: where, since, prompt }: StructureInfo = STRUCTURES[id];
    if (!prompt) return false;
    if (since && version && number(version) < number(since)) return false;
    return !dimension || where === 'any' || where === dimension || !['overworld', 'the_nether', 'the_end'].includes(dimension);
  });
}

/** 16×16 pixel art as SVG markup. */
export function pixelSvg(icon: string[]): string {
  const rects = icon.map((r) => {
    const [fill, x, y, w, h] = r.split(' ');
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#${fill}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}
