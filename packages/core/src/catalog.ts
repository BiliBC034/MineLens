import type { Lang, Text } from './structures.ts';

export interface DecisionOption {
  /** What the model reads. Jeff is English only. */
  prompt: string;
  /** What people read. */
  label: Text;
}

export interface DecisionSpec {
  title: Text;
  question: string;
  options: Record<string, DecisionOption>;
  /** Below this probability the app says nothing rather than guess. */
  threshold: number;
}

/** Everything Jeff is asked about a screenshot: closed questions, one probability per option. */
export const DECISIONS = {
  scene: {
    title: { es: 'Escena', en: 'Scene' },
    question: 'What is the main subject of this Minecraft screenshot?',
    threshold: 0.45,
    options: {
      build: { label: { es: 'Construcción', en: 'Build' }, prompt: 'a player-made build, structure or tower seen from outside' },
      landscape: { label: { es: 'Paisaje', en: 'Landscape' }, prompt: 'a natural landscape or terrain view' },
      cave: { label: { es: 'Cueva o mina', en: 'Cave or mine' }, prompt: 'a cave, mine or underground tunnel' },
      interior: { label: { es: 'Interior', en: 'Interior' }, prompt: 'the inside of a room or building, with walls, floor and ceiling' },
      mobs: { label: { es: 'Mobs', en: 'Mobs' }, prompt: 'mobs, monsters, villagers or animals standing in view' },
      player: { label: { es: 'Jugador', en: 'Player' }, prompt: 'a close-up of the head or body of a player character' },
      menu: { label: { es: 'Menú o inventario', en: 'Menu or inventory' }, prompt: 'an open inventory, chest, crafting or menu screen' },
    },
  },
  sky: {
    title: { es: 'Cielo', en: 'Sky' },
    question: 'What does the sky look like in this Minecraft screenshot?',
    threshold: 0.5,
    options: {
      day: { label: { es: 'Día', en: 'Day' }, prompt: 'blue daytime sky' },
      night: { label: { es: 'Noche', en: 'Night' }, prompt: 'dark night sky with stars or moon' },
      sunset: { label: { es: 'Atardecer o amanecer', en: 'Sunset or sunrise' }, prompt: 'orange sunset or sunrise sky' },
      none: { label: { es: 'Sin cielo', en: 'No sky' }, prompt: 'no sky is visible' },
    },
  },
  dimension: {
    title: { es: 'Dimensión', en: 'Dimension' },
    question: 'Which Minecraft dimension is this?',
    threshold: 0.5,
    options: {
      overworld: { label: { es: 'Overworld', en: 'Overworld' }, prompt: 'the Overworld' },
      the_nether: { label: { es: 'Nether', en: 'Nether' }, prompt: 'the Nether' },
      the_end: { label: { es: 'End', en: 'End' }, prompt: 'the End' },
    },
  },
  place: {
    title: { es: 'Entorno', en: 'Surroundings' },
    question: 'What kind of place surrounds the player in this Minecraft screenshot?',
    threshold: 0.4,
    options: {
      forest: { label: { es: 'Bosque', en: 'Forest' }, prompt: 'forest or jungle with many green trees' },
      cherry: { label: { es: 'Cerezos', en: 'Cherry grove' }, prompt: 'cherry grove with pink blossom trees' },
      plains: { label: { es: 'Llanura', en: 'Plains' }, prompt: 'open grass plains' },
      mountains: { label: { es: 'Montañas', en: 'Mountains' }, prompt: 'mountains or cliffs' },
      desert: { label: { es: 'Desierto', en: 'Desert' }, prompt: 'sandy desert or badlands' },
      snow: { label: { es: 'Nieve', en: 'Snow' }, prompt: 'snow and ice' },
      ocean: { label: { es: 'Mar o costa', en: 'Sea or coast' }, prompt: 'ocean, river or beach' },
      underground: { label: { es: 'Bajo tierra', en: 'Underground' }, prompt: 'underground stone or deepslate' },
      nether: { label: { es: 'Nether', en: 'Nether' }, prompt: 'netherrack, lava or nether bricks' },
      indoors: { label: { es: 'Dentro de un edificio', en: 'Inside a building' }, prompt: 'indoors, inside a building' },
      void: { label: { es: 'Vacío', en: 'Void' }, prompt: 'empty sky or void with no terrain' },
    },
  },
  water: {
    title: { es: 'Agua', en: 'Water' },
    question: 'Is there water in this Minecraft screenshot?',
    threshold: 0.7,
    options: {
      yes: { label: { es: 'Con agua', en: 'Water in view' }, prompt: 'yes, blue water is visible' },
      no: { label: { es: 'Sin agua', en: 'No water' }, prompt: 'no water is visible' },
    },
  },
} satisfies Record<string, DecisionSpec>;

export type DecisionKey = keyof typeof DECISIONS;

export function decisionLabel(key: string, value: string, lang: Lang): string {
  const spec = Object.hasOwn(DECISIONS, key) ? (DECISIONS as Record<string, DecisionSpec>)[key] : undefined;
  return spec && Object.hasOwn(spec.options, value) ? spec.options[value].label[lang] : value;
}

/** The open models the desktop app runs, by the names their authors gave them. */
export const MODEL_NAMES = { decider: 'Intern-Decision 2B', writer: 'Qwen3.5 0.8B' };
