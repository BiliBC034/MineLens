// Placement rules from Minecraft 26.4.1 (data/minecraft/worldgen/structure_set). Strongholds follow rings, not a grid.
export interface StructureSet {
  spacing: number;
  separation: number;
  salt: number;
  triangular?: boolean;
  frequency?: number;
  reduction?: 'legacy_type_1' | 'legacy_type_2' | 'legacy_type_3';
}

export const STRUCTURE_SETS: Record<string, StructureSet> = {
  abandoned_camp: { spacing: 37, separation: 8, salt: 91231127 },
  ancient_city: { spacing: 24, separation: 8, salt: 20083232 },
  buried_treasure: { spacing: 1, separation: 0, salt: 0, frequency: 0.01, reduction: 'legacy_type_2' },
  desert_pyramid: { spacing: 32, separation: 8, salt: 14357617 },
  end_city: { spacing: 20, separation: 11, salt: 10387313, triangular: true },
  igloo: { spacing: 32, separation: 8, salt: 14357618 },
  jungle_pyramid: { spacing: 32, separation: 8, salt: 14357619 },
  mineshaft: { spacing: 1, separation: 0, salt: 0, frequency: 0.004, reduction: 'legacy_type_3' },
  fortress: { spacing: 27, separation: 4, salt: 30084232 },
  bastion_remnant: { spacing: 27, separation: 4, salt: 30084232 },
  nether_fossil: { spacing: 2, separation: 1, salt: 14357921 },
  monument: { spacing: 32, separation: 5, salt: 10387313, triangular: true },
  ocean_ruin: { spacing: 20, separation: 8, salt: 14357621 },
  pillager_outpost: { spacing: 32, separation: 8, salt: 165745296, frequency: 0.2, reduction: 'legacy_type_1' },
  ruined_portal: { spacing: 40, separation: 15, salt: 34222645 },
  shipwreck: { spacing: 24, separation: 4, salt: 165745295 },
  swamp_hut: { spacing: 32, separation: 8, salt: 14357620 },
  trail_ruins: { spacing: 34, separation: 8, salt: 83469867 },
  trial_chambers: { spacing: 34, separation: 12, salt: 94251327 },
  village: { spacing: 34, separation: 8, salt: 10387312 },
  mansion: { spacing: 80, separation: 20, salt: 10387319, triangular: true },
};
