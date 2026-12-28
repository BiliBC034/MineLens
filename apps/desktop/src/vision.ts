import {
  type Decision,
  DECISIONS,
  type DecisionSpec,
  FINDS,
  type FindGroup,
  isFind,
  isStructure,
  type Lang,
  possibleFinds,
  possibleStructures,
  type Shot,
  STRUCTURES,
  type World,
  biomeName,
  biomeOf,
  biomesOf,
  decisionLabel,
  dimensionOf,
  findsOf,
  parseSeed,
  seedWeight,
  structureOf,
} from '@minelens/core';
import type { Engine } from './engine.ts';

/** Intern-Decision's own prompt, word for word: huggingface.co/internlm/Intern-Decision-2B, inference.py. */
const SYSTEM =
  'You are a careful decision assistant. Use the state and decision schema in the user message to make the requested decisions. For every field, choose exactly one answer symbol (e.g. A, B, C, ...) from its listed options and return one valid JSON object mapping each field name to its chosen symbol. Use the field names and symbols exactly as given. Do not include explanations, Markdown, or extra text.';
/** The model takes a small letter for its capital, so the options that matter have to fit in the first 26. */
const SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** The model's published calibration. */
const TEMPERATURE = 2.1005;
/** Below this the app does not claim to have seen a structure. The seed makes the odds more trustworthy. */
const SURE = 0.5;
const SURE_WITH_SEED = 0.4;
/** Below this it is not even worth suggesting. */
const POSSIBLE = 0.05;
/** The same two limits for ores, mobs and spawners, measured on 245 labelled pictures. */
const SEEN = 0.45;
const SEEN_STRICT = 0.75;
const GLIMPSED = 0.25;
/** Found under ground: by daylight, something else is nearly always being mistaken for them. */
const BURIED = new Set(['spawner', 'diamond_ore', 'redstone_ore', 'lapis_ore', 'gold_ore']);
/** Any dark corner of the Nether looks like it has some. */
const COMMONPLACE = new Set(['nether_gold_ore']);

export interface Question {
  key: string;
  question: string;
  options: [id: string, description: string][];
}

/** Two looks at a screenshot: all of it, and its centre enlarged, where people point at things. */
export interface Views {
  whole: Buffer;
  centre: Buffer;
}

export interface Analysis {
  tags: Record<string, Decision>;
  maybe: string[];
}

/** Every question about a picture in one reading: the answers are the probabilities of each option's symbol. */
export async function ask(engine: Engine, jpeg: Buffer, questions: Question[]): Promise<Record<string, Decision[]>> {
  const schema = questions
    .map((q) => [`${q.key}: ${q.question}`, ...q.options.map(([id, text], i) => `    ${SYMBOLS[i]} = ${id}: ${text}`)].join('\n'))
    .join('\n');
  let prompt = `<|im_start|>system\n${SYSTEM}<|im_end|>\n<|im_start|>user\nPicture 1: {image}Return one answer for every field using the supplied answer symbols.\n\n## State\n"The attached Minecraft screenshot."\n## Decision schema\n${schema}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n{`;
  const answers: Record<string, Decision[]> = {};
  for (const [n, q] of questions.entries()) {
    prompt += `${n ? '<decision>",' : ''}\n    "${q.key}": "`;
    answers[q.key] = readOptions(await engine.nextToken(prompt, jpeg), q.options.map(([id]) => id));
  }
  return answers;
}

export function readOptions(next: Map<string, number>, ids: string[]): Decision[] {
  const weights = ids.map((_, i) => (next.get(SYMBOLS[i]) ?? 0) ** (1 / TEMPERATURE));
  return normalise(ids.map((value, i) => ({ value, p: weights[i] })));
}

function normalise(options: Decision[]): Decision[] {
  const total = options.reduce((n, o) => n + o.p, 0);
  if (!total) throw new Error('El modelo no ha elegido ninguna opción.');
  return options.map((o) => ({ value: o.value, p: o.p / total })).sort((a, b) => b.p - a.p);
}

const NO_STRUCTURE = 'none of these: natural terrain, or something built by the player';

/** Everything the F3 screen has not already answered exactly. */
export function questionsFor(shot: Shot): Question[] {
  const structures = possibleStructures(shot.dimension, shot.gameVersion);
  return [
    {
      key: 'structure',
      question: 'Which generated Minecraft structure is visible in this screenshot?',
      options: [['none', NO_STRUCTURE], ...structures.map((id): [string, string] => [id, STRUCTURES[id].prompt])],
    },
    ...Object.entries(DECISIONS as Record<string, DecisionSpec>)
      .filter(([key]) => key !== 'dimension' || !shot.dimension)
      .map(([key, spec]) => ({
        key,
        question: spec.question,
        options: Object.entries(spec.options).map(([id, o]): [string, string] => [id, o.prompt]),
      })),
  ];
}

type Option = Question['options'][number];

/** One question per group, with the things most easily taken for a find among the options. */
const FIND_QUESTIONS: Record<FindGroup, { question: string; none: string; others?: Option[] }> = {
  block: {
    question: 'Which special block can be seen in this Minecraft screenshot?',
    none: 'none of these, only ordinary blocks',
    others: [
      ['chest', 'a chest or a barrel'],
      ['light', 'a torch, lantern, lamp or glowstone'],
      ['lava', 'lava or magma'],
      ['portal', 'purple portal or obsidian'],
      ['redstone', 'a redstone block or machine'],
    ],
  },
  ore: {
    question: 'Which ore can be seen in this Minecraft screenshot?',
    none: 'no ore, only plain stone, deepslate, netherrack or terrain',
    others: [
      ['solid', 'a solid block of one colour, such as sponge, gold, redstone or lapis block'],
      ['mushroom', 'red mushrooms, red leaves or nether wart'],
      ['copper', 'copper blocks, bricks or terracotta in a building'],
      ['fire', 'lava, fire or glowing lights'],
    ],
  },
  land: { question: 'Which animal can be seen in this Minecraft screenshot?', none: 'no animal in view' },
  water: { question: 'Which water animal can be seen in this Minecraft screenshot?', none: 'no water animal in view' },
  people: {
    question: 'Which villager, illager or golem can be seen in this Minecraft screenshot?',
    none: 'nobody in view',
    others: [
      ['player', 'a player with a human skin'],
      ['stand', 'an armor stand or a statue'],
    ],
  },
  monster: { question: 'Which monster can be seen in this Minecraft screenshot?', none: 'no monster in view' },
};

const describeFind = (id: string): Option => [id, (isFind(id) && FINDS[id].prompt) || id];

/** What could be in the picture, asked in groups small enough for one letter per option. */
export function findQuestions(shot: Shot): Question[] {
  return (Object.keys(FIND_QUESTIONS) as FindGroup[]).flatMap((key) => {
    const ids = possibleFinds(key, shot.dimension);
    const { question, none, others = [] } = FIND_QUESTIONS[key];
    return ids.length ? [{ key, question, options: [['none', none], ...ids.map(describeFind), ...others] }] : [];
  });
}

/**
 * Each group offers its two best, and they compete in one last question. On its own a group nearly always finds a
 * lookalike; put side by side with the real thing, the lookalike loses.
 */
export async function findThings(engine: Engine, views: Views, shot: Shot): Promise<Pick<Shot, 'finds' | 'maybeFinds'>> {
  const answers = await ask(engine, views.whole, findQuestions(shot));
  const first = new Map(
    Object.values(answers).flatMap((odds) =>
      odds
        .filter((o) => isFind(o.value) && o.p >= 0.1)
        .slice(0, 2)
        .map((o) => [o.value, o.p]),
    ),
  );
  if (!first.size) return { finds: [], maybeFinds: [] };
  // The whole picture proposes and its centre, enlarged, decides: as good as asking both twice, in half the time.
  const { subject } = await ask(engine, views.centre, [
    {
      key: 'subject',
      question: 'Which of these can clearly be seen in this Minecraft screenshot?',
      options: [['none', 'none of these, only terrain, plants, buildings or plain blocks'], ...[...first.keys()].map(describeFind)],
    },
  ]);
  const daylight = ['day', 'sunset'].includes(shot.tags?.sky?.value ?? '');
  // The two kinds of spawner look the same to the model, but only one of them is in trial chambers.
  const trial = structureOf(shot) === 'trial_chambers';
  const odds = subject
    .filter((o) => first.has(o.value))
    .map((o) => ({ value: o.value, p: round(Math.sqrt(o.p * first.get(o.value)!)) }))
    .sort((a, b) => b.p - a.p);
  const sure = (o: Decision) => o.p >= (COMMONPLACE.has(o.value) || (daylight && BURIED.has(o.value)) ? SEEN_STRICT : SEEN);
  const name = (id: string) => (trial && id === 'spawner' ? 'trial_spawner' : id);
  return {
    finds: odds.filter(sure).map((o) => ({ ...o, value: name(o.value) })),
    maybeFinds: odds
      .filter((o) => !sure(o) && o.p >= GLIMPSED)
      .map((o) => name(o.value))
      .slice(0, 3),
  };
}

const round = (p: number) => Math.round(p * 1000) / 1000;

export async function decideAll(engine: Engine, views: Views, shot: Shot, world?: World): Promise<Analysis> {
  const questions = questionsFor(shot);
  const answers = await ask(engine, views.whole, questions);
  const closer = await ask(engine, views.centre, questions.slice(0, 1));

  const tags: Record<string, Decision> = {};
  for (const [key, spec] of Object.entries(DECISIONS as Record<string, DecisionSpec>)) {
    const best = answers[key]?.[0];
    if (best && best.p >= spec.threshold) tags[key] = { value: best.value, p: round(best.p) };
  }
  const { sure, maybe } = weighStructure(average(answers.structure, closer.structure), shot, world);
  if (sure) tags.structure = sure;
  return { tags, maybe };
}

function average(a: Decision[], b: Decision[]): Decision[] {
  const second = new Map(b.map((o) => [o.value, o.p]));
  return normalise(a.map((o) => ({ value: o.value, p: o.p + (second.get(o.value) ?? 0) })));
}

/** What the model saw, weighed by what the seed can have put there. */
export function weighStructure(seen: Decision[], shot: Shot, world?: World): { sure?: Decision; maybe: string[] } {
  const seed = parseSeed(world?.seed ?? '');
  const { x, z } = shot;
  const known = seed !== null && x !== undefined && z !== undefined;
  const biomeAt = biomesOf(world, shot.dimension, shot.gameVersion);
  const odds = known ? normalise(seen.map((o) => ({ value: o.value, p: o.p * seedWeight(o.value, seed, x, z, biomeAt) }))) : seen;
  const [best] = odds;
  const sure = best.value !== 'none' && best.p >= (known ? SURE_WITH_SEED : SURE);
  const maybe = odds
    .filter((o) => o.value !== 'none' && o.p >= POSSIBLE)
    .map((o) => o.value)
    .slice(0, 3);
  return sure ? { sure: { value: best.value, p: round(best.p) }, maybe: [] } : { maybe };
}

/** What the model is told before a picture: without it, it only sees a world of blocks. */
const DESCRIBE: Record<Lang, { system: string; known: string; ask: string }> = {
  es: {
    system:
      'Eres un experto en Minecraft y escribes los pies de foto del álbum de un jugador. Cada imagen es una captura de pantalla del videojuego Minecraft. Cuenta en tercera persona qué se ve y cómo es el lugar, con los nombres que tienen las cosas en Minecraft. Nombra solo lo que se distingue con claridad. No menciones los textos de la pantalla, la barra de objetos, la mano del jugador ni que es un juego de bloques.',
    known: 'Datos ya comprobados, usa esos mismos nombres',
    ask: 'Escribe el pie de foto en español: una sola frase de menos de 20 palabras que empiece directamente por lo principal, sin «En» ni «Se ve».',
  },
  en: {
    system:
      "You are a Minecraft expert writing the captions of a player's album. Each image is a screenshot of the video game Minecraft. Say in the third person what can be seen and what the place is like, with the names things have in Minecraft. Only name what can be clearly made out. Do not mention the text on screen, the hotbar, the player's hand or that it is a game of blocks.",
    known: 'Already verified, use those same names',
    ask: 'Write the caption in English: a single sentence of fewer than 20 words that starts straight with the main thing, without “In” or “There is”.',
  },
};
/** Below this, in the Overworld, neither the sky nor the biome above can be seen. */
const UNDERGROUND = 50;

/** What is known of a picture, and helps to describe it: the player's word first, then the seed's and the model's. */
export function knownOf(shot: Shot, lang: Lang, world?: World): string[] {
  const say = (es: string, en: string) => ({ es, en })[lang];
  const structure = structureOf(shot);
  const finds = findsOf(shot);
  const dimension = dimensionOf(shot);
  const biome = biomeOf(shot, world);
  const { scene, sky, place } = Object.fromEntries(Object.entries(shot.tags ?? {}).map(([key, d]) => [key, d.value]));
  const outside = !dimension || dimension === 'overworld';
  const covered = scene === 'cave' || scene === 'interior' || (outside && shot.y !== undefined && shot.y < UNDERGROUND);
  return [
    structure && `${say('la estructura es', 'the structure is')}: ${STRUCTURES[structure].name[lang]}`,
    finds.length && `${say('se ve', 'in view')}: ${finds.map((id) => FINDS[id].name[lang]).join(', ')}`,
    dimension === 'the_nether' && say('está en el Nether', 'it is in the Nether'),
    dimension === 'the_end' && say('está en el End', 'it is in the End'),
    scene === 'cave' && say('es una cueva o una mina', 'it is a cave or a mine'),
    scene === 'interior' && say('es un interior', 'it is indoors'),
    !covered && biome && `${say('bioma', 'biome')}: ${biomeName(biome, lang)}`,
    !covered && !biome && place && `${say('entorno', 'surroundings')}: ${decisionLabel('place', place, lang).toLowerCase()}`,
    !covered && outside && sky && { day: say('es de día', 'it is day'), night: say('es de noche', 'it is night'), sunset: say('atardece o amanece', 'it is sunset or sunrise') }[sky],
  ].filter((fact) => typeof fact === 'string' && fact !== '') as string[];
}

/** One sentence about a picture, told what is already known of it. */
export async function describe(engine: Engine, jpeg: Buffer, shot: Shot, lang: Lang, world?: World): Promise<string> {
  const { system, known, ask } = DESCRIBE[lang];
  const facts = knownOf(shot, lang, world);
  const res = await engine.chat({
    messages: [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpeg.toString('base64')}` } },
          { type: 'text', text: facts.length ? `${known}: ${facts.join('; ')}.\n${ask}` : ask },
        ],
      },
    ],
    max_tokens: 70,
    temperature: 0,
    // Against going round in circles. It only looks back a little, or it would avoid the names that it has just been told.
    repeat_penalty: 1.1,
    repeat_last_n: 24,
    chat_template_kwargs: { enable_thinking: false },
  });
  return cleanCaption(res.choices[0]?.message.content ?? '');
}

export function cleanCaption(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  s = s.replace(/^(En (la|esta) (imagen|captura|escena)[^,]*, )?(se (observa|ve|muestra|aprecia)n? )?/i, '').replace(/^(the|this) (image|scene|screenshot) (shows|features|depicts) /i, '');
  // That it is a world of blocks goes without saying.
  s = s.replace(/^(en )?un mundo de bloques( [a-záéíóúñ]+)?( con|,| que muestra| muestra) /i, '').replace(/ (en|de) (un mundo de )?minecraft\b/i, '').replace(/ in (a |the )?(world of )?minecraft( world)?\b/i, '');
  s = s.replace(/^(in )?a (blocky )?world of blocks( with|,| showing| shows)? /i, '');
  const end = s.search(/[.!?](\s|$)/);
  if (end >= 0) s = s.slice(0, end);
  // A sentence cut by the token limit ends at its last comma.
  else if (s.includes(',')) s = s.slice(0, s.lastIndexOf(','));
  return s && `${s[0].toUpperCase()}${s.slice(1)}.`;
}
