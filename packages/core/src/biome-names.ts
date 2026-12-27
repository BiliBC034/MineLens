import { NEW_BIOMES } from './new-content.ts';
import type { Lang } from './structures.ts';

/** Colour on the map, and name in Spanish and in English. */
const BIOMES: Record<string, [colour: string, es: string, en: string]> = {
  ...NEW_BIOMES,
  // Water
  ocean: ['2c5f96', 'Océano', 'Ocean'],
  deep_ocean: ['214a7a', 'Océano profundo', 'Deep ocean'],
  warm_ocean: ['2fa3b5', 'Océano cálido', 'Warm ocean'],
  lukewarm_ocean: ['2f82ac', 'Océano tibio', 'Lukewarm ocean'],
  deep_lukewarm_ocean: ['25688f', 'Océano tibio profundo', 'Deep lukewarm ocean'],
  cold_ocean: ['3a6aa0', 'Océano frío', 'Cold ocean'],
  deep_cold_ocean: ['2c5384', 'Océano frío profundo', 'Deep cold ocean'],
  frozen_ocean: ['8fb3d6', 'Océano helado', 'Frozen ocean'],
  deep_frozen_ocean: ['7599c2', 'Océano helado profundo', 'Deep frozen ocean'],
  river: ['4a86bf', 'Río', 'River'],
  frozen_river: ['a9c8e3', 'Río helado', 'Frozen river'],
  // Shores
  beach: ['ecdfa4', 'Playa', 'Beach'],
  snowy_beach: ['f1eddc', 'Playa nevada', 'Snowy beach'],
  stony_shore: ['9b9c94', 'Costa rocosa', 'Stony shore'],
  // Open land
  plains: ['9cc465', 'Llanura', 'Plains'],
  sunflower_plains: ['c2cf56', 'Llanura de girasoles', 'Sunflower plains'],
  meadow: ['83c58a', 'Prado', 'Meadow'],
  savanna: ['c2b75c', 'Sabana', 'Savanna'],
  savanna_plateau: ['ab9f52', 'Meseta de sabana', 'Savanna plateau'],
  windswept_savanna: ['d6c978', 'Sabana ventiscosa', 'Windswept savanna'],
  desert: ['efcf7e', 'Desierto', 'Desert'],
  mushroom_fields: ['a5628d', 'Campo de champiñones', 'Mushroom fields'],
  // Woods
  forest: ['5a9a48', 'Bosque', 'Forest'],
  flower_forest: ['7fb35f', 'Bosque floral', 'Flower forest'],
  birch_forest: ['7eb277', 'Abedular', 'Birch forest'],
  old_growth_birch_forest: ['6aa06b', 'Abedular ancestral', 'Old growth birch forest'],
  dappled_forest: ['c98a45', 'Bosque moteado', 'Dappled forest'],
  dark_forest: ['37672f', 'Bosque oscuro', 'Dark forest'],
  pale_garden: ['b5bbb0', 'Jardín pálido', 'Pale garden'],
  cherry_grove: ['f0a9c4', 'Cerezal', 'Cherry grove'],
  taiga: ['3f7a5c', 'Taiga', 'Taiga'],
  old_growth_pine_taiga: ['5f7a4a', 'Taiga de pinos ancestral', 'Old growth pine taiga'],
  old_growth_spruce_taiga: ['4c6848', 'Taiga de abetos ancestral', 'Old growth spruce taiga'],
  jungle: ['3f9a2c', 'Jungla', 'Jungle'],
  sparse_jungle: ['6fb045', 'Jungla dispersa', 'Sparse jungle'],
  bamboo_jungle: ['8abf2f', 'Jungla de bambú', 'Bamboo jungle'],
  swamp: ['57704a', 'Pantano', 'Swamp'],
  mangrove_swamp: ['6b8a3a', 'Manglar', 'Mangrove swamp'],
  // Badlands
  badlands: ['d2763a', 'Tierras baldías', 'Badlands'],
  eroded_badlands: ['e8934f', 'Tierras baldías erosionadas', 'Eroded badlands'],
  wooded_badlands: ['b1814a', 'Tierras baldías frondosas', 'Wooded badlands'],
  // Heights
  windswept_hills: ['7d8f82', 'Colinas ventiscosas', 'Windswept hills'],
  windswept_gravelly_hills: ['949a94', 'Colinas pedregosas ventiscosas', 'Windswept gravelly hills'],
  windswept_forest: ['5e8068', 'Bosque ventiscoso', 'Windswept forest'],
  stony_peaks: ['a9a79c', 'Cumbres rocosas', 'Stony peaks'],
  jagged_peaks: ['dfe6ea', 'Cumbres escarpadas', 'Jagged peaks'],
  frozen_peaks: ['c6dcee', 'Cumbres heladas', 'Frozen peaks'],
  snowy_slopes: ['e9f1f4', 'Ladera nevada', 'Snowy slopes'],
  grove: ['a3c4b4', 'Abetal', 'Grove'],
  // Snow
  snowy_plains: ['f7fafb', 'Llanura nevada', 'Snowy plains'],
  ice_spikes: ['b4e1f4', 'Picos de hielo', 'Ice spikes'],
  snowy_taiga: ['86ada0', 'Taiga nevada', 'Snowy taiga'],
  // Nether
  nether_wastes: ['8a3230', 'Desiertos del Nether', 'Nether wastes'],
  soul_sand_valley: ['6b5a50', 'Valle de almas', 'Soul sand valley'],
  crimson_forest: ['c22f35', 'Bosque carmesí', 'Crimson forest'],
  warped_forest: ['2a8f86', 'Bosque distorsionado', 'Warped forest'],
  basalt_deltas: ['56525c', 'Deltas de basalto', 'Basalt deltas'],
  // End
  the_end: ['d9d59a', 'El End', 'The End'],
  small_end_islands: ['17131f', 'El End (islas pequeñas)', 'Small End islands'],
  end_barrens: ['8f8b68', 'El End (zona árida)', 'End barrens'],
  end_midlands: ['c2bd84', 'El End (zona media)', 'End midlands'],
  end_highlands: ['b58cc0', 'El End (zona elevada)', 'End highlands'],
};

export const BIOME_IDS = Object.keys(BIOMES);

export const biomeName = (id: string, lang: Lang) => (Object.hasOwn(BIOMES, id) ? BIOMES[id][lang === 'es' ? 1 : 2] : id.replace(/_/g, ' '));

/** As 0xRRGGBB. */
export const biomeColour = (id: string) => parseInt(Object.hasOwn(BIOMES, id) ? BIOMES[id][0] : '808080', 16);
