// Which controls the interface has, and which ones the tests have used. While building, every button, link and field of
// the source gets a mark; while running, the page says which marks it shows and which ones somebody touches.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'svelte/compiler';

const LIST = path.join(import.meta.dirname, '.build/controls.json');

/** What counts as using each one. A field that cannot be written in is used by going into it. */
const USED_BY = { button: 'click', a: 'click', summary: 'click', input: 'input', select: 'input', textarea: 'input' };
/** Things that can be done to an element besides the obvious. */
const GESTURES = ['onpointerdown', 'onwheel', 'onkeydown'];

/** Every control of a component: where it is, what it looks like, and what using it means. */
function controlsOf(code, file) {
  const found = [];
  const walk = (node, hidden) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return void node.forEach((n) => walk(n, hidden));
    if (node.type === 'RegularElement') {
      const names = node.attributes.map((a) => a.name);
      hidden ||= names.includes('hidden');
      const events = GESTURES.filter((g) => names.includes(g)).map((g) => g.slice(2));
      if (USED_BY[node.name]) events.push(names.includes('readonly') ? 'focusin' : USED_BY[node.name]);
      if (events.length && !hidden) {
        const line = code.slice(0, node.start).split('\n').length;
        const column = node.start - code.lastIndexOf('\n', node.start - 1);
        found.push({ id: `${file}:${line}:${column}`, events, at: node.start + 1 + node.name.length, source: code.slice(node.start, node.end).replace(/\s+/g, ' ').slice(0, 110) });
      }
    }
    for (const [key, value] of Object.entries(node)) if (key !== 'parent') walk(value, hidden);
  };
  walk(parse(code, { modern: true }).fragment, false);
  return found;
}

/** The plugin for Vite that leaves the marks, and a list of all of them. */
export function markControls() {
  const all = {};
  return {
    name: 'mark-controls',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/apps\/ui\/src\/\w+\.svelte$/.test(id.replaceAll('\\', '/'))) return null;
      let marked = code;
      for (const { id: control, events, at, source } of controlsOf(code, path.basename(id)).sort((a, b) => b.at - a.at)) {
        all[control] = { events, source };
        marked = `${marked.slice(0, at)} data-control="${control}"${marked.slice(at)}`;
      }
      return { code: marked, map: null };
    },
    closeBundle() {
      fs.mkdirSync(path.dirname(LIST), { recursive: true });
      fs.writeFileSync(LIST, JSON.stringify(all, null, 1));
    },
  };
}

/** Runs in the page: tells `window.controlUsed` about everything that shows up and everything that is touched. */
export function recorder() {
  if (window.recording) return;
  window.recording = true;
  const told = new Set();
  const tell = (event, id) => {
    if (told.has(event + id)) return;
    told.add(event + id);
    void window.controlUsed(event, id);
  };
  for (const type of ['click', 'input', 'pointerdown', 'wheel', 'keydown', 'focusin']) {
    addEventListener(type, (e) => {
      for (let el = e.target; el instanceof Element; el = el.parentElement) if (el.dataset.control) tell(type, el.dataset.control);
    }, { capture: true, passive: true });
  }
  setInterval(() => {
    for (const el of document.querySelectorAll('[data-control]')) if (el.checkVisibility()) tell('seen', el.dataset.control);
  }, 200);
}

/** What has been seen and used on one platform. */
export class Usage {
  seen = new Set();
  used = new Set();

  record = (event, id) => {
    this.seen.add(id);
    if (event !== 'seen') this.used.add(`${event} ${id}`);
  };

  /** The controls that were there and nobody tried, unless `except` says why. */
  missing(except = {}) {
    const all = JSON.parse(fs.readFileSync(LIST, 'utf8'));
    return [...this.seen].sort().flatMap((id) =>
      all[id].events
        .filter((event) => !this.used.has(`${event} ${id}`) && !Object.keys(except).some((x) => id.startsWith(x)))
        .map((event) => `${event} ${id} ${all[id].source}`),
    );
  }

  save(platform) {
    fs.writeFileSync(path.join(path.dirname(LIST), `seen-${platform}.json`), JSON.stringify([...this.seen]));
  }
}

/** `node controls.mjs`, after every platform has run: a control that none of them has shown is one that nobody tests. */
if (import.meta.main) {
  const dir = path.dirname(LIST);
  const seen = new Set(fs.readdirSync(dir).filter((f) => f.startsWith('seen-')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
  // Only the phone has these, and they are tried there.
  const phone = /sendPicture|appUpdate/;
  const never = Object.entries(JSON.parse(fs.readFileSync(LIST, 'utf8'))).filter(([id, { source }]) => !seen.has(id) && !phone.test(source));
  for (const [id, { source }] of never) console.error(`Never shown: ${id} ${source}`);
  console.log(`${seen.size} controls shown, ${never.length} never`);
  process.exitCode = never.length ? 1 : 0;
}
