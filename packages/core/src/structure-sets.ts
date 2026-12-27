// Made by scripts/generate-worldgen.mjs from the game's own data. Do not edit by hand.

export interface StructureSet {
  spacing: number;
  separation: number;
  salt: number;
  triangular?: boolean;
  frequency?: number;
  reduction?: 'legacy_type_1' | 'legacy_type_2' | 'legacy_type_3';
  /** Biomes it may start in, when that depends on the biome seen from above. */
  biomes?: string[];
}

/** Strongholds are not here: they follow rings, not a grid. */
export const STRUCTURE_SETS: Record<string, StructureSet> = {
  abandoned_camp: { spacing: 37, separation: 8, salt: 91231127, biomes: ['bamboo_jungle', 'birch_forest', 'cherry_grove', 'dappled_forest', 'flower_forest', 'forest', 'meadow', 'old_growth_birch_forest', 'old_growth_pine_taiga', 'old_growth_spruce_taiga', 'pale_garden', 'savanna', 'snowy_taiga', 'sparse_jungle', 'swamp', 'taiga', 'windswept_forest', 'wooded_badlands'] },
  ancient_city: { spacing: 24, separation: 8, salt: 20083232 },
  buried_treasure: { spacing: 1, separation: 0, salt: 0, frequency: 0.01, reduction: 'legacy_type_2', biomes: ['beach', 'snowy_beach'] },
  desert_pyramid: { spacing: 32, separation: 8, salt: 14357617, biomes: ['desert'] },
  end_city: { spacing: 20, separation: 11, salt: 10387313, triangular: true, biomes: ['end_highlands', 'end_midlands'] },
  igloo: { spacing: 32, separation: 8, salt: 14357618, biomes: ['snowy_plains', 'snowy_slopes', 'snowy_taiga'] },
  jungle_pyramid: { spacing: 32, separation: 8, salt: 14357619, biomes: ['bamboo_jungle', 'jungle'] },
  mineshaft: { spacing: 1, separation: 0, salt: 0, frequency: 0.004, reduction: 'legacy_type_3' },
  fortress: { spacing: 27, separation: 4, salt: 30084232, biomes: ['basalt_deltas', 'crimson_forest', 'nether_wastes', 'soul_sand_valley', 'warped_forest'] },
  bastion_remnant: { spacing: 27, separation: 4, salt: 30084232, biomes: ['crimson_forest', 'nether_wastes', 'soul_sand_valley', 'warped_forest'] },
  nether_fossil: { spacing: 2, separation: 1, salt: 14357921, biomes: ['soul_sand_valley'] },
  monument: { spacing: 32, separation: 5, salt: 10387313, triangular: true, biomes: ['deep_cold_ocean', 'deep_frozen_ocean', 'deep_lukewarm_ocean', 'deep_ocean'] },
  ocean_ruin: { spacing: 20, separation: 8, salt: 14357621, biomes: ['cold_ocean', 'deep_cold_ocean', 'deep_frozen_ocean', 'deep_lukewarm_ocean', 'deep_ocean', 'frozen_ocean', 'lukewarm_ocean', 'ocean', 'warm_ocean'] },
  pillager_outpost: { spacing: 32, separation: 8, salt: 165745296, frequency: 0.2, reduction: 'legacy_type_1', biomes: ['cherry_grove', 'desert', 'frozen_peaks', 'grove', 'jagged_peaks', 'meadow', 'plains', 'savanna', 'snowy_plains', 'snowy_slopes', 'stony_peaks', 'taiga'] },
  ruined_portal: { spacing: 40, separation: 15, salt: 34222645 },
  shipwreck: { spacing: 24, separation: 4, salt: 165745295, biomes: ['beach', 'cold_ocean', 'deep_cold_ocean', 'deep_frozen_ocean', 'deep_lukewarm_ocean', 'deep_ocean', 'frozen_ocean', 'lukewarm_ocean', 'ocean', 'snowy_beach', 'warm_ocean'] },
  swamp_hut: { spacing: 32, separation: 8, salt: 14357620, biomes: ['swamp'] },
  trail_ruins: { spacing: 34, separation: 8, salt: 83469867, biomes: ['jungle', 'old_growth_birch_forest', 'old_growth_pine_taiga', 'old_growth_spruce_taiga', 'snowy_taiga', 'taiga'] },
  trial_chambers: { spacing: 34, separation: 12, salt: 94251327 },
  village: { spacing: 34, separation: 8, salt: 10387312, biomes: ['desert', 'meadow', 'plains', 'savanna', 'snowy_plains', 'taiga'] },
  mansion: { spacing: 80, separation: 20, salt: 10387319, triangular: true, biomes: ['dark_forest', 'pale_garden'] },
};
