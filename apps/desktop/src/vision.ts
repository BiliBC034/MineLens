import {
  type Decision,
  DECISIONS,
  type DecisionSpec,
  isStructure,
  type Lang,
  possibleStructures,
  type Shot,
  STRUCTURES,
  type World,
  biomesOf,
  decisionLabel,
  parseSeed,
  seedWeight,
} from '@minelens/core';
import type { Engine } from './engine.ts';

/** Intern-Decision's own prompt, word for word: huggingface.co/internlm/Intern-Decision-2B, inference.py. */
const SYSTEM =
  'You are a careful decision assistant. Use the state and decision schema in the user message to make the requested decisions. For every field, choose exactly one answer symbol (e.g. A, B, C, ...) from its listed options and return one valid JSON object mapping each field name to its chosen symbol. Use the field names and symbols exactly as given. Do not include explanations, Markdown, or extra text.';
const SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** The model's published calibration. */
const TEMPERATURE = 2.1005;
/** Below this the app does not claim to have seen a structure. The seed makes the odds more trustworthy. */
const SURE = 0.5;
const SURE_WITH_SEED = 0.4;
/** Below this it is not even worth suggesting. */
const POSSIBLE = 0.05;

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

/** Answers that say something is absent only tempt the describing model to talk about it. */
const ABSENT = new Set(['sky:none', 'water:no']);

/** One sentence, steered by what the other model is sure of so that it contradicts it less. */
export async function describe(engine: Engine, jpeg: Buffer, shot: Shot, lang: Lang): Promise<string> {
  const known = Object.entries(shot.tags ?? {})
    .filter(([key, d]) => !ABSENT.has(`${key}:${d.value}`))
    .map(([key, d]) =>
      isStructure(d.value) && key === 'structure' ? STRUCTURES[d.value].name[lang] : decisionLabel(key, d.value, lang),
    )
    .map((label) => label.toLowerCase());
  const hint = known.length ? ` ${lang === 'es' ? 'Pistas' : 'Hints'}: ${known.join(', ')}.` : '';
  const res = await engine.chat({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpeg.toString('base64')}` } },
          {
            type: 'text',
            text:
              lang === 'es'
                ? `Escena de un mundo de bloques.${hint} Di en español, en una sola frase de menos de 20 palabras, qué es lo principal que se ve, con sus formas y colores. Ignora los textos y los iconos superpuestos.`
                : `Scene from a world of blocks.${hint} Say in English, in a single sentence of fewer than 20 words, what the main thing in view is, with its shapes and colours. Ignore overlaid text and icons.`,
          },
        ],
      },
    ],
    max_tokens: 70,
    temperature: 0,
    repeat_penalty: 1.1,
    chat_template_kwargs: { enable_thinking: false },
  });
  return cleanCaption(res.choices[0]?.message.content ?? '');
}

export function cleanCaption(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  s = s.replace(/^(En (la|esta) (imagen|captura|escena)[^,]*, )?(se (observa|ve|muestra|aprecia)n? )?/i, '').replace(/^(the|this) (image|scene|screenshot) (shows|features|depicts) /i, '');
  // The small model likes to start by saying it is a world of blocks, which goes without saying.
  s = s.replace(/^(en )?un mundo de bloques( [a-záéíóúñ]+)?( con|,| que muestra| muestra) /i, '');
  s = s.replace(/^(in )?a (blocky )?world of blocks( with|,| showing| shows)? /i, '');
  const end = s.search(/[.!?](\s|$)/);
  if (end >= 0) s = s.slice(0, end);
  // A sentence cut by the token limit ends at its last comma.
  else if (s.includes(',')) s = s.slice(0, s.lastIndexOf(','));
  return s && `${s[0].toUpperCase()}${s.slice(1)}.`;
}
