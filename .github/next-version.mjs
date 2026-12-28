// Which version comes next, from the titles of what has been merged since the last one. Tags are the only place where
// the version is written down: nobody has to raise it by hand.
import { execFileSync } from 'node:child_process';

export const TITLE = /^(feat|fix|perf|docs|refactor|test|ci|build|chore|revert)(\([\w ,/-]+\))?(!)?: \S/;

/** `messages` are whole commit messages. Gives nothing when there is nothing in them that people would notice. */
export function nextVersion(last, messages) {
  const [major, minor, patch] = last.replace(/^v/, '').split('.').map(Number);
  const kinds = messages.map((message) => {
    const [, kind, , breaking] = TITLE.exec(message) ?? [];
    if (!kind) return 0;
    if (breaking || /^BREAKING CHANGE: /m.test(message)) return 3;
    return { feat: 2, fix: 1, perf: 1 }[kind] ?? 0;
  });
  const most = Math.max(0, ...kinds);
  if (!most) return null;
  // Before 1.0, what breaks things only raises the middle number.
  if (most === 3 && major > 0) return `${major + 1}.0.0`;
  return most >= 2 ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

if (import.meta.main) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const last = git('describe', '--tags', '--abbrev=0', '--match', 'v*');
  const messages = git('log', '--format=%B%x00', `${last}..HEAD`).split('\0').map((m) => m.trim()).filter(Boolean);
  const version = nextVersion(last, messages);
  console.error(`${messages.length} commits since ${last}: ${version ? `v${version}` : 'nothing to release'}`);
  if (version) console.log(`tag=v${version}`);
}
