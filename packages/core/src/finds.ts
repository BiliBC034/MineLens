import { NEW_FINDS } from './new-content.ts';
import type { Text } from './structures.ts';

export type FindKind = 'spawner' | 'ore' | 'mob';
/** The question that asks for it. Mobs are split so that none has more than 26 options, one per letter. */
export type FindGroup = 'block' | 'ore' | 'land' | 'water' | 'people' | 'monster';
type Where = 'overworld' | 'the_nether' | 'the_end' | 'any';

export interface FindInfo {
  kind: FindKind;
  group: FindGroup;
  name: Text;
  dimension: Where;
  /** Two colours: the ore's rock and mineral, or the mob's egg and spots. */
  colours: [string, string];
  /** What the model reads. Without it the model is not asked, because it cannot tell it from its relatives. */
  prompt?: string;
}

const find =
  (kind: FindKind, group: FindGroup, dimension: Where) =>
  (es: string, en: string, colours: string, prompt?: string): FindInfo => ({
    kind,
    group,
    dimension,
    name: { es, en },
    colours: colours.split(' ') as [string, string],
    prompt,
  });

const spawner = find('spawner', 'block', 'any');
const ore = find('ore', 'ore', 'overworld');
const netherOre = find('ore', 'ore', 'the_nether');
const land = find('mob', 'land', 'overworld');
const water = find('mob', 'water', 'overworld');
const people = find('mob', 'people', 'overworld');
const monster = find('mob', 'monster', 'overworld');
const nether = find('mob', 'monster', 'the_nether');
const anywhere = find('mob', 'monster', 'any');
const end = find('mob', 'monster', 'the_end');

/** Things worth writing down that are not a structure. A picture can have several. Ids and names are the game's own. */
export const FINDS = {
  ...NEW_FINDS,

  spawner: spawner('Generador de criaturas (spawner)', 'Monster spawner', '1f2b38 f08a24', 'monster spawner: a dark cage block of thin bars with a flame or a tiny mob spinning inside'),
  trial_spawner: spawner('Generador de desafío', 'Trial spawner', '3c4650 e8862e'),

  coal_ore: ore('Carbón', 'Coal ore', '7d7d7d 2b2b2b', 'coal ore: stone with black specks'),
  copper_ore: ore('Cobre', 'Copper ore', '7d7d7d d9784a', 'copper ore: stone with orange and green specks'),
  iron_ore: ore('Hierro', 'Iron ore', '7d7d7d d8af93', 'iron ore: stone with beige specks'),
  gold_ore: ore('Oro', 'Gold ore', '7d7d7d f8d33c', 'gold ore: stone with bright yellow specks'),
  redstone_ore: ore('Redstone', 'Redstone ore', '7d7d7d e0140a', 'redstone ore: stone with red specks'),
  lapis_ore: ore('Lapislázuli', 'Lapis lazuli ore', '7d7d7d 2a56c6', 'lapis lazuli ore: stone with dark blue specks'),
  diamond_ore: ore('Diamante', 'Diamond ore', '7d7d7d 5decf5', 'diamond ore: stone with light cyan specks'),
  emerald_ore: ore('Esmeralda', 'Emerald ore', '7d7d7d 17dd62', 'emerald ore: stone with a bright green gem'),
  nether_gold_ore: netherOre('Oro del Nether', 'Nether gold ore', '6f2f2f f8d33c', 'nether gold ore: red netherrack with yellow specks'),
  nether_quartz_ore: netherOre('Cuarzo del Nether', 'Nether quartz ore', '6f2f2f ece5dc', 'nether quartz ore: red netherrack with white specks'),
  ancient_debris: netherOre('Escombros ancestrales', 'Ancient debris', '5c463d a98b7c', 'ancient debris: a brown block with a spiral on top'),

  allay: land('Allay', 'Allay', '2fb6e8 a8f0ff', 'allay: a tiny light blue flying fairy'),
  armadillo: land('Armadillo', 'Armadillo', 'ad716d 824848', 'armadillo: a small reddish brown animal with a banded shell'),
  axolotl: water('Ajolote', 'Axolotl', 'fbc1e3 a62d74', 'axolotl: a small pink, yellow or blue swimming animal with gills'),
  bat: land('Murciélago', 'Bat', '4c3e30 0f0f0f', 'bat: a tiny dark brown flying animal'),
  bee: land('Abeja', 'Bee', 'edc343 43241b', 'bee: a yellow and black striped insect with wings'),
  camel: land('Camello', 'Camel', 'fcc369 cb9337', 'camel: a tall sandy animal with a hump'),
  cat: land('Gato', 'Cat', 'efc88e 957256', 'cat: a small cat'),
  chicken: land('Pollo', 'Chicken', 'a1a1a1 ff0000', 'chicken: a small white bird with a yellow beak'),
  cod: water('Bacalao', 'Cod', 'c1a76a e5c48b'),
  copper_golem: people('Gólem de cobre', 'Copper golem', 'd9784a 5fa08a', 'copper golem: a small orange or green metal robot'),
  cow: land('Vaca', 'Cow', '443626 a1a1a1', 'cow: a brown and white cow with small horns'),
  dolphin: water('Delfín', 'Dolphin', '223b4d f9f9f9', 'dolphin: a grey dolphin'),
  donkey: land('Burro', 'Donkey', '534539 867566', 'donkey: a grey brown donkey with long ears'),
  fox: land('Zorro', 'Fox', 'd5b69f cc6920', 'fox: an orange or white fox'),
  frog: water('Rana', 'Frog', 'd07444 ffc77c', 'frog: a small wide frog'),
  glow_squid: water('Calamar luminoso', 'Glow squid', '095656 85f1bc', 'glow squid: a glowing turquoise squid'),
  goat: land('Cabra', 'Goat', 'a5947c 55493e', 'goat: a white goat with horns'),
  happy_ghast: land('Ghast feliz', 'Happy ghast', 'f9f9f9 9ad0e8', 'happy ghast: a huge white floating cube with a smile and tentacles'),
  horse: land('Caballo', 'Horse', 'c09e7d eee500', 'horse: a horse'),
  iron_golem: people('Gólem de hierro', 'Iron golem', 'dbcdc1 74a332', 'iron golem: a big pale iron giant with long arms and vines'),
  llama: land('Llama', 'Llama', 'c09e7d 995f40', 'llama: a woolly llama with a long neck'),
  mooshroom: land('Mooshroom', 'Mooshroom', 'a00f10 b7b7b7', 'mooshroom: a red cow with mushrooms on its back'),
  mule: land('Mula', 'Mule', '1b0200 51331d'),
  nautilus: water('Nautilo', 'Nautilus', 'c98a6b f3e2cf', 'nautilus: a swimming animal in a spiral shell'),
  ocelot: land('Ocelote', 'Ocelot', 'efde7d 564434', 'ocelot: a yellow spotted wild cat'),
  panda: land('Panda', 'Panda', 'e7e7e7 1b1b22', 'panda: a black and white bear'),
  parrot: land('Loro', 'Parrot', '0da70b ff0000', 'parrot: a small colourful bird'),
  pig: land('Cerdo', 'Pig', 'f0a5a2 db635f', 'pig: a pink pig'),
  polar_bear: land('Oso polar', 'Polar bear', 'f2f2f2 959590', 'polar bear: a big white bear'),
  pufferfish: water('Pez globo', 'Pufferfish', 'f6b201 37c3f2'),
  rabbit: land('Conejo', 'Rabbit', '995f40 734831', 'rabbit: a very small animal with long ears'),
  salmon: water('Salmón', 'Salmon', 'a00f10 0e8474', 'fish: small fish swimming, salmon or cod'),
  sheep: land('Oveja', 'Sheep', 'e7e7e7 ffb5b5', 'sheep: a woolly sheep'),
  skeleton_horse: land('Caballo esqueleto', 'Skeleton horse', '68684f e5e5d8'),
  sniffer: land('Sniffer', 'Sniffer', '8f2d20 3f9b58', 'sniffer: a huge red and green furry animal with a yellow snout'),
  snow_golem: people('Gólem de nieve', 'Snow golem', 'd9f2f2 e3901d', 'snow golem: a snowman with a pumpkin head'),
  squid: water('Calamar', 'Squid', '223b4d 708899', 'squid: a dark blue squid with tentacles'),
  sulfur_cube: land('Cubo de azufre', 'Sulfur cube', 'd8cf4a 8f8a2c', 'sulfur cube: a yellow slime-like cube'),
  tadpole: water('Renacuajo', 'Tadpole', '6d533d 160a00'),
  trader_llama: land('Llama ambulante', 'Trader llama', 'eaa430 456296'),
  tropical_fish: water('Pez tropical', 'Tropical fish', 'ef6915 fff9ef', 'tropical fish: small colourful fish'),
  turtle: water('Tortuga', 'Turtle', 'e7e7e7 00afaf', 'turtle: a green sea turtle'),
  villager: people('Aldeano', 'Villager', '563c33 bd8b72', 'villager: a person with a big nose, folded arms and a robe'),
  wandering_trader: people('Vendedor ambulante', 'Wandering trader', '456296 eaa430', 'wandering trader: a person with a big nose and a blue hooded robe'),
  wolf: land('Lobo', 'Wolf', 'd7d3d3 ceaf96', 'wolf: a grey wolf or dog'),
  zombie_horse: land('Caballo zombi', 'Zombie horse', '315234 97c284'),

  bogged: monster('Ciénago', 'Bogged', '8a9c72 314d1b'),
  breeze: monster('Breeze', 'Breeze', 'af94df 9166df', 'breeze: a purple wind spirit whirling in a trial chamber'),
  camel_husk: monster('Camello disecado', 'Camel husk', 'a08a5c 5e4d33'),
  cave_spider: monster('Araña de cueva', 'Cave spider', '0c424e a80e0e'),
  creaking: monster('Crepitante', 'Creaking', '5f5f5f fc7812', 'creaking: a tall dead tree creature with orange eyes'),
  creeper: monster('Creeper', 'Creeper', '0da70b 000000', 'creeper: a green armless monster with four short feet and a sad black face'),
  drowned: water('Ahogado', 'Drowned', '8ff1d7 799c65', 'drowned: a turquoise zombie in water'),
  elder_guardian: water('Guardián anciano', 'Elder guardian', 'ceccba 747693'),
  enderman: anywhere('Enderman', 'Enderman', '161616 cc00fa', 'enderman: a very tall thin black figure with purple eyes'),
  endermite: monster('Endermite', 'Endermite', '161616 6e6e6e'),
  evoker: people('Evocador', 'Evoker', '959b9b 1e1c1a'),
  frostbite: monster('Escarchado', 'Frostbite', 'bfe3ee 5d8fa8'),
  guardian: water('Guardián', 'Guardian', '5a8272 f17d30', 'guardian: a spiky fish with one big eye'),
  husk: monster('Disecado', 'Husk', '797061 e6cc94'),
  parched: monster('Momificado', 'Parched', 'cfbf93 7a6a48'),
  phantom: monster('Fantasma', 'Phantom', '43518a 88ff00', 'phantom: a blue winged monster in the night sky'),
  pillager: people('Saqueador', 'Pillager', '532f36 959b9b', 'pillager: a grey-skinned person with a crossbow'),
  ravager: monster('Devastador', 'Ravager', '757470 5b5049', 'ravager: a huge grey horned beast'),
  silverfish: monster('Lepisma', 'Silverfish', '6e6e6e 303030'),
  skeleton: monster('Esqueleto', 'Skeleton', 'c1c1c1 494949', 'skeleton: a thin light grey skeleton with a bow'),
  slime: monster('Slime', 'Slime', '51a03e 7ebf6e', 'slime: a green translucent cube'),
  spider: monster('Araña', 'Spider', '342d27 a80e0e', 'spider: a big black spider with red eyes'),
  stray: monster('Errante', 'Stray', '617677 ddeaea'),
  vex: monster('Vex', 'Vex', '7a90a4 e8edf1'),
  vindicator: people('Vindicador', 'Vindicator', '959b9b 275e61', 'vindicator: a grey-skinned person with an axe'),
  warden: monster('Warden', 'Warden', '0f4649 39d6e0', 'warden: a huge dark teal monster with horns and glowing chest'),
  witch: people('Bruja', 'Witch', '340000 51a03e', 'witch: a person with a big nose, a pointed black hat and a purple robe'),
  wither: anywhere('Wither', 'Wither', '141414 4d72a0', 'wither: a floating black monster with three skulls'),
  zombie: monster('Zombi', 'Zombie', '00afaf 799c65', 'zombie: a green-skinned person with a blue shirt'),
  zombie_nautilus: water('Nautilo zombi', 'Zombie nautilus', '5c7a5a 9cb48a'),
  zombie_villager: monster('Aldeano zombi', 'Zombie villager', '563c33 799c65'),

  blaze: nether('Blaze', 'Blaze', 'f6b201 fff87e', 'blaze: a floating yellow head with spinning golden rods and smoke'),
  ghast: nether('Ghast', 'Ghast', 'f9f9f9 bcbcbc', 'ghast: a huge white floating cube with tentacles and closed eyes'),
  hoglin: nether('Hoglin', 'Hoglin', 'c66e55 5f6464', 'hoglin: a big pink brown boar with tusks'),
  magma_cube: nether('Cubo de magma', 'Magma cube', '340000 fcfc00', 'magma cube: a dark red cube with yellow glowing cracks'),
  piglin: nether('Piglin', 'Piglin', '995f40 f9f3a4', 'piglin: a pig person in brown clothes with gold'),
  piglin_brute: nether('Piglin bruto', 'Piglin brute', '592a10 f9f3a4'),
  strider: nether('Lavagante', 'Strider', '9c3436 4d494d', 'strider: a red two-legged ball walking on lava'),
  wither_skeleton: nether('Esqueleto del Wither', 'Wither skeleton', '141414 474d4d', 'wither skeleton: a tall black skeleton with a stone sword'),
  zoglin: nether('Zoglin', 'Zoglin', 'c66e55 e6e6e6'),
  zombified_piglin: nether('Piglin zombificado', 'Zombified piglin', 'ea9393 4c7129', 'zombified piglin: a pink and green rotting pig person with a gold sword'),

  ender_dragon: end('Enderdragón', 'Ender dragon', '1c1c1c e079fa', 'ender dragon: a huge black dragon with purple eyes'),
  shulker: end('Shulker', 'Shulker', '946794 4d3852', 'shulker: a purple box that opens, stuck to a wall'),
} satisfies Record<string, FindInfo>;

export type FindId = keyof typeof FINDS;

export const isFind = (id: string | undefined): id is FindId => id !== undefined && Object.hasOwn(FINDS, id);

/** What can be in a place, for the model to choose from: everything when the place is not known. */
export function possibleFinds(group: FindGroup, dimension?: string): FindId[] {
  return (Object.keys(FINDS) as FindId[]).filter((id) => {
    const f: FindInfo = FINDS[id];
    if (f.group !== group || !f.prompt) return false;
    return f.dimension === 'any' || f.dimension === dimension || !['overworld', 'the_nether', 'the_end'].includes(dimension ?? '');
  });
}

/** Drawn from two colours, so that ninety mobs do not need ninety drawings: rock with specks, a cage, or a spawn egg. */
export function findIcon(id: FindId): string[] {
  const [a, b] = FINDS[id].colours;
  const shapes: Record<FindKind, string[]> = {
    ore: ['A 0 0 16 16', 'B 3 2 3 2', 'B 2 4 2 1', 'B 10 3 2 3', 'B 12 4 2 1', 'B 6 7 4 2', 'B 5 9 2 1', 'B 2 11 2 2', 'B 11 10 3 2', 'B 10 12 2 1', 'B 6 13 2 1'],
    spawner: ['A 1 1 14 14', '0b0f14 3 3 10 10', 'B 6 6 4 5', 'ffd866 7 8 2 3', 'A 5 1 1 14', 'A 10 1 1 14', 'A 1 5 14 1', 'A 1 10 14 1'],
    mob: ['A 6 1 4 1', 'A 5 2 6 2', 'A 4 4 8 2', 'A 3 6 10 6', 'A 4 12 8 2', 'A 5 14 6 1', 'B 6 3 2 2', 'B 9 6 3 2', 'B 4 8 2 2', 'B 8 10 2 2', 'B 6 13 2 1'],
  };
  return shapes[FINDS[id].kind].map((r) => r.replace('A', a).replace('B', b));
}
