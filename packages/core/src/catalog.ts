export interface DecisionOption {
  /** What the model reads. Jeff is English only. */
  prompt: string;
  /** What people read. */
  label: string;
}

export interface DecisionSpec {
  title: string;
  question: string;
  options: Record<string, DecisionOption>;
  /** Below this probability the app says nothing rather than guess. */
  threshold: number;
}

/** Everything Jeff is asked about a screenshot: closed questions, one probability per option. */
export const DECISIONS = {
  scene: {
    title: 'Escena',
    question: 'What is the main subject of this Minecraft screenshot?',
    threshold: 0.45,
    options: {
      build: { label: 'Construcción', prompt: 'a player-made build, structure or tower seen from outside' },
      landscape: { label: 'Paisaje', prompt: 'a natural landscape or terrain view' },
      cave: { label: 'Cueva o mina', prompt: 'a cave, mine or underground tunnel' },
      interior: { label: 'Interior', prompt: 'the inside of a room or building, with walls, floor and ceiling' },
      mobs: { label: 'Mobs', prompt: 'mobs, monsters, villagers or animals standing in view' },
      player: { label: 'Jugador', prompt: 'a close-up of the head or body of a player character' },
      menu: { label: 'Menú o inventario', prompt: 'an open inventory, chest, crafting or menu screen' },
    },
  },
  sky: {
    title: 'Cielo',
    question: 'What does the sky look like in this Minecraft screenshot?',
    threshold: 0.5,
    options: {
      day: { label: 'Día', prompt: 'blue daytime sky' },
      night: { label: 'Noche', prompt: 'dark night sky with stars or moon' },
      sunset: { label: 'Atardecer o amanecer', prompt: 'orange sunset or sunrise sky' },
      none: { label: 'Sin cielo', prompt: 'no sky is visible' },
    },
  },
  dimension: {
    title: 'Dimensión',
    question: 'Which Minecraft dimension is this?',
    threshold: 0.5,
    options: {
      overworld: { label: 'Overworld', prompt: 'the Overworld' },
      the_nether: { label: 'Nether', prompt: 'the Nether' },
      the_end: { label: 'End', prompt: 'the End' },
    },
  },
  place: {
    title: 'Entorno',
    question: 'What kind of place surrounds the player in this Minecraft screenshot?',
    threshold: 0.4,
    options: {
      forest: { label: 'Bosque', prompt: 'forest or jungle with many green trees' },
      cherry: { label: 'Cerezos', prompt: 'cherry grove with pink blossom trees' },
      plains: { label: 'Llanura', prompt: 'open grass plains' },
      mountains: { label: 'Montañas', prompt: 'mountains or cliffs' },
      desert: { label: 'Desierto', prompt: 'sandy desert or badlands' },
      snow: { label: 'Nieve', prompt: 'snow and ice' },
      ocean: { label: 'Mar o costa', prompt: 'ocean, river or beach' },
      underground: { label: 'Bajo tierra', prompt: 'underground stone or deepslate' },
      nether: { label: 'Nether', prompt: 'netherrack, lava or nether bricks' },
      indoors: { label: 'Dentro de un edificio', prompt: 'indoors, inside a building' },
      void: { label: 'Vacío', prompt: 'empty sky or void with no terrain' },
    },
  },
  water: {
    title: 'Agua',
    question: 'Is there water in this Minecraft screenshot?',
    threshold: 0.7,
    options: {
      yes: { label: 'Con agua', prompt: 'yes, blue water is visible' },
      no: { label: 'Sin agua', prompt: 'no water is visible' },
    },
  },
} satisfies Record<string, DecisionSpec>;

export type DecisionKey = keyof typeof DECISIONS;

export function decisionLabel(key: string, value: string): string {
  const spec = (DECISIONS as Record<string, DecisionSpec>)[key];
  return spec?.options[value]?.label ?? value;
}
