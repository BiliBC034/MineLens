import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TITLE, nextVersion } from '../.github/next-version.mjs';

test('the version follows the titles of what has been merged', () => {
  assert.equal(nextVersion('v0.6.0', ['feat: mark places as done']), '0.7.0');
  assert.equal(nextVersion('v0.6.1', ['fix(map): the arrows work again', 'docs: a better readme']), '0.6.2');
  assert.equal(nextVersion('v0.6.1', ['fix: a', 'feat: b', 'perf: c']), '0.7.0');
  assert.equal(nextVersion('v0.6.0', ['feat!: another format']), '0.7.0');
  assert.equal(nextVersion('v1.2.3', ['fix: a\n\nBREAKING CHANGE: older apps stop syncing']), '2.0.0');
  assert.equal(nextVersion('v0.6.0', ['docs: a', 'ci: b', 'Minecraft 26.5']), null);
  assert.equal(nextVersion('v0.6.0', []), null);
});

test('titles have a shape', () => {
  for (const good of ['feat: a', 'fix(ui): b', 'feat(ui, core)!: c']) assert.match(good, TITLE);
  for (const bad of ['Feat: a', 'add things', 'feat:a', 'feature: a', 'feat: ']) assert.doesNotMatch(bad, TITLE);
});
