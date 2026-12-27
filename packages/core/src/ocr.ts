import { GLYPHS } from './font.ts';

/** Raw pixels, tightly packed. `channels` is 3 (RGB) or 4 (RGBA). */
export interface Pixels {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
}

export interface TextLine {
  text: string;
  /** Position in screen pixels. */
  x: number;
  y: number;
  /** GUI scale the text was drawn at. */
  scale: number;
}

interface TrieNode {
  next: Map<number, TrieNode>;
  char?: string;
}

const root: TrieNode = { next: new Map() };
for (const [char, hex] of Object.entries(GLYPHS)) {
  let node = root;
  for (let i = 0; i < hex.length; i += 2) {
    const col = parseInt(hex.slice(i, i + 2), 16);
    let child = node.next.get(col);
    if (!child) node.next.set(col, (child = { next: new Map() }));
    node = child;
  }
  node.char = char;
}

/**
 * Text colours worth trying, together: the classic F3 grey, the slightly darker one it came out as before 26.1, plain
 * white (HUD mods, chat), and the panels that 26.4 brought, with grey labels, white values and dimmer punctuation on the same line.
 */
const COLOURS = [[0xe0], [0xdd], [0xff], [0xe0, 0xff, 0xd0]];
const TOLERANCE = 2;
const SPACE_COLUMNS = 4;

/**
 * Reads text drawn with the game's own bitmap font. The GUI is drawn on an integer grid, so after sampling the
 * screenshot at the GUI scale every glyph matches its bitmap exactly: no model, no guessing.
 */
export function readPixelText(img: Pixels, accept: (line: string) => boolean, maxScale = 8): TextLine[] {
  let best: TextLine[] = [];
  for (const colours of COLOURS) {
    for (let scale = 1; scale <= maxScale; scale++) {
      const lines = readAtScale(img, colours, scale);
      if (!lines.some((l) => accept(l.text))) continue;
      const size = (ls: TextLine[]) => ls.reduce((n, l) => n + l.text.length, 0);
      if (size(lines) > size(best)) best = lines;
    }
    if (best.length) return best;
  }
  return best;
}

function readAtScale(img: Pixels, colours: number[], scale: number): TextLine[] {
  const w = Math.floor(img.width / scale);
  const h = Math.floor(img.height / scale);
  if (w < 40 || h < 8) return [];

  // Text is always a neutral grey: one table lookup per pixel says whether it is one of ours.
  const wanted = new Uint8Array(256);
  for (const c of colours) wanted.fill(1, c - TOLERANCE, Math.min(255, c + TOLERANCE) + 1);
  const grid = new Uint8Array(w * h);
  const mid = scale >> 1;
  for (let y = 0; y < h; y++) {
    const row = (y * scale + mid) * img.width;
    for (let x = 0; x < w; x++) {
      const i = (row + x * scale + mid) * img.channels;
      const r = img.data[i];
      if (wanted[r] && Math.abs(img.data[i + 1] - r) <= TOLERANCE && Math.abs(img.data[i + 2] - r) <= TOLERANCE) {
        grid[y * w + x] = 1;
      }
    }
  }

  const lines: TextLine[] = [];
  const cols = new Uint8Array(w);
  for (let y = 0; y + 8 <= h; y++) {
    let any = 0;
    for (let x = 0; x < w; x++) {
      let b = 0;
      for (let r = 0; r < 8; r++) b |= grid[(y + r) * w + x] << r;
      cols[x] = b;
      any |= b;
    }
    if (any) for (const l of decodeRow(cols)) lines.push({ ...l, x: l.x * scale, y: y * scale, scale });
  }
  return lines;
}

function decodeRow(cols: Uint8Array): { text: string; x: number }[] {
  const out: { text: string; x: number }[] = [];
  let text = '';
  let start = 0;
  let blanks = 0;
  const flush = () => {
    // Rows that cut through a line of text only yield punctuation.
    if (text.length >= 4 && /[A-Za-z0-9]/.test(text)) out.push({ text, x: start });
    text = '';
  };

  let x = 0;
  while (x < cols.length) {
    if (cols[x] === 0) {
      blanks++;
      x++;
      continue;
    }
    const hit = matchGlyph(cols, x);
    if (!hit) {
      flush();
      x++;
      blanks = 0;
      continue;
    }
    // One blank column separates letters; a space adds four more.
    const spaces = Math.round((blanks - 1) / SPACE_COLUMNS);
    if (text && spaces > 2) flush();
    else if (text && spaces > 0) text += ' '.repeat(spaces);
    if (!text) start = x;
    text += hit.char;
    x += hit.width;
    blanks = 0;
  }
  flush();
  return out;
}

/** Longest glyph starting at `x` that is followed by a blank column. */
function matchGlyph(cols: Uint8Array, x: number): { char: string; width: number } | null {
  let node: TrieNode | undefined = root;
  let best: { char: string; width: number } | null = null;
  for (let i = x; i <= cols.length; i++) {
    if (node.char && (i === cols.length || cols[i] === 0)) best = { char: node.char, width: i - x };
    if (i === cols.length) break;
    node = node.next.get(cols[i]);
    if (!node) break;
  }
  return best;
}
