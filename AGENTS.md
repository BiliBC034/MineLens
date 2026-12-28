# Working on MineLens

For anybody who changes this repository, person or AI agent. Read it before you touch anything. `CLAUDE.md` only points here.

## Rules that are easy to break

1. **New code, comments, tests, commits and documentation are in English.** Some older messages are in Spanish and can stay. What people read in the app exists in both languages, in `packages/core/src/i18n.ts`; the legal texts are in `apps/ui/src/lib/legal.ts`.
2. **Nothing reaches `main` without a pull request.** The branch is protected. Never push to it, never force it, never skip a check.
3. **Never raise a version by hand.** Tags are the only source of truth, and `main.yml` makes them. The `version` fields in the `package.json` files mean nothing.
4. **This repository is public.** No real server addresses, seeds, coordinates, emails, player names or screenshots of anybody, not even in tests. Use made-up data: `play.example.org`, `ana@example.com`. No secrets either.
5. **Never point a test or an experiment at the real Firebase project.** Tests talk to the emulators. Do not run `firebase deploy`: merging does it.
6. **What the app keeps, or whom it sends it to, is a legal matter.** If that changes, change `legal.ts` in the same pull request, and its date. The site measures nothing before somebody accepts, and the apps never measure anything.
7. **Every button has to be pressed by a test, on every platform where it shows up.** The end-to-end tests fail otherwise. See Tests.
8. **Coordinates are never guessed.** They are read by comparing the game's font pixel by pixel, never with AI.

## Layout

| Path | What it is |
|---|---|
| `packages/core/src` | Pure TypeScript with no platform in it, used by everything else |
| `… f3.ts`, `ocr.ts`, `font.ts` | Reading the F3 screen |
| `… seed.ts`, `biomes.ts`, `*-tables.ts` | The game's arithmetic. The tables are generated: do not edit them |
| `… structures.ts`, `finds.ts`, `catalog.ts` | What can be recognised, with names, icons and what the model is told |
| `… new-content.ts`, `versions.ts` | Written by the robot that follows Minecraft |
| `… share.ts` | Albums and public links: all the logic, as lists of writes, for both clouds |
| `… shot.ts`, `world.ts`, `bridge.ts` | The main types. `Bridge` is what the desktop app offers to the interface |
| `… i18n.ts` | Every sentence of the interface, as `[Spanish, English]` |
| `apps/desktop/src` | Electron's main process |
| `… pipeline.ts` | The heart: import, AI, descriptions, upload, one picture at a time |
| `… vision.ts`, `engine.ts`, `models.ts` | The questions for the model, and llama.cpp |
| `… library.ts`, `worlds.ts`, `albums.ts` | What is kept on the computer, in JSON files |
| `… cloud.ts` | Firestore over REST. The desktop app does not use the Firebase SDK |
| `apps/ui/src` | Svelte 5 components, with runes. The same code is the site, the phone app and the window |
| `… lib/source.ts` | Where the interface gets its data: `desktopSource` or `cloudSource` |
| `… lib/cloud.ts` | Firestore with the SDK, for the web and Android |
| `apps/mobile` | Capacitor. Nearly nothing here is ours: the interface comes from `apps/ui` |
| `firestore.rules` | Who can read and write. The real protection of people's data is here |
| `test/rules.test.mjs`, `test/sync.test.mjs` | Rules and syncing, against the emulators |
| `test/e2e` | The real site and apps, driven like a person would |
| `.github/workflows` | See Releases |

`window.minelens` exists only in the desktop app (`bridge`), and `Capacitor.isNativePlatform()` is true only on Android. If neither, it is the site. A change to the interface reaches all three, so think of all three.

## Commands

Node 24 runs the TypeScript directly; there is no build step for tests.

```bash
npm install
npm run check          # types of everything. Always before committing
npm test               # unit tests, a few seconds
npm run test:rules     # rules and syncing. Needs firebase-tools and Java 21
npm run test:web       # the site. E2E_BROWSER=firefox or webkit for the others
npm run test:desktop   # the desktop app. On a Linux without a screen: xvfb-run -a npm run test:desktop
npm run test:e2e       # both, and that no control has been forgotten
npm run test:android   # needs an emulator running, ANDROID_HOME and a JDK 21
npm run desktop        # opens the app with your own data: careful, it is the real cloud
```

Playwright uses the Chrome that is installed. For the other browsers: `npx playwright-core install firefox webkit`.

## Making a change

- Say it with fewer words and fewer lines. Prefer removing to adding. No abstraction before the second use, no option that nobody asked for, no fallback for what cannot happen.
- Comments say why, not what. If something looks odd because of a measurement or a bug, write that down.
- Look for the logic in `packages/core` first. If the web and the desktop both need it, it belongs there.
- Texts: a key in `i18n.ts` with both languages. Short, plain, and without exclamation marks.
- Colours and sizes come from the variables in `apps/ui/src/app.css`. Check the phone (390 px) and both colour schemes.
- Text cannot be selected unless it has the class `copyable`. Give it to names, coordinates, seeds and anything else worth copying.
- An `$effect` that reads an object runs again whenever a sync changes it. If it resets what somebody is typing, that is a bug: depend on the id, and use `untrack` for the rest.
- New structure: an entry in `structures.ts`. New ore or mob: a line in `finds.ts`. New language: `i18n.ts` and `LANGS`.

### Things that have to change together

| If you change… | …also |
|---|---|
| The questions for the model, or the model | Raise `ANALYSIS`, `SEARCH` or `CAPTION` in `pipeline.ts`, and every picture is looked at again. Measure before and after with real screenshots |
| What the F3 or log readers understand | Raise `READER` in `pipeline.ts` |
| A field of a picture, a world or an album | `EDITABLE` or the type in core, `firestore.rules`, both clouds, and `test/rules.test.mjs` |
| What is written to an album | `share.ts`. What comes from other people is cleaned there (`fromAlbum`, `cleanAlbum`) before it is shown |
| Something in `Bridge` | `bridge.ts`, `preload.ts`, `main.ts`, and `source.ts` if the web can do it too |
| A Capacitor plugin | Both `apps/ui/package.json` and `apps/mobile/package.json` |
| An address that the site calls or embeds | The Content-Security-Policy in `firebase.json` |

Older versions of the apps stay installed for a while and read the same database. Add fields; do not rename or remove them, and do not make a rule stricter than what the last versions send.

### App Check

The site (reCAPTCHA Enterprise) and Android (Play Integrity) tell Firebase who they are: `apps/ui/src/lib/app-check.ts`. **It is not enforced, and turning it on for Firestore or Authentication would leave every desktop app without the cloud**, because they cannot prove who they are. Doing it needs a way for the desktop to get a token first, and a while for people to update. What protects people's data is `firestore.rules`.

reCAPTCHA is only loaded when somebody signs in or opens a public link, never for reading the site, and nothing may break when it is blocked. The privacy and cookie policies say all this.

### Syncing, in short

The last edit of each picture wins (`editedAt`). A world that the computer found by itself has `editedAt: 1`, so it never beats what a person has said. Pictures are identified by their hash and worlds of a server by its address, so signing out and in again duplicates nothing: `test/sync.test.mjs` checks it, and it has to go on being true.

## Tests

Every fix comes with a test that failed before it, and every feature with tests of what it does.

- **Unit:** next to the code, in `packages/core/test` and `apps/desktop/test`.
- **Rules and syncing:** any change to `firestore.rules`, `share.ts`, or either `cloud.ts`.
- **End to end:** `test/e2e/tour.mjs` is one walk through the app that the web, the phone, Android and the desktop all take. `web.test.mjs`, `desktop.test.mjs` and `android.test.mjs` add what only each of them has.

While building for these tests, `controls.mjs` marks every button, link and field with the file and line it comes from. If one is shown and nobody uses it, the last test fails and names it. The way to fix that is to use it in the tour and check what it does, not to leave it out.

When one of the web tests fails on GitHub, the run keeps a recording: download `traces-…` and open it with `npx playwright-core show-trace`. A test that fails now and then has a cause, in the test or in the app: find it.

Use `eventually` instead of waiting a fixed time. Find things as a person would, by their text or label, with `t('key')`. The AI engine is a fake one that always gives the same answer.

## Pull requests

1. Update `main` first, because the robot changes it by itself. Then `git switch -c short-name`.
2. Commit, push the branch, and open the pull request with `gh pr create`.
3. **The title becomes the commit on `main`, and decides the version.** It looks like `kind: what changes for people`, in the imperative and in lower case:

   | Title | Version |
   |---|---|
   | `feat: tick places off as done` | 0.6.0 → 0.7.0 |
   | `fix(map): the arrows work again`, `perf: …` | 0.6.0 → 0.6.1 |
   | `docs:`, `test:`, `ci:`, `refactor:`, `build:`, `chore:` | No new version of the apps. The site is deployed anyway |
   | `feat!: …`, or `BREAKING CHANGE:` in the description | The middle number until 1.0, and the first one after |

4. In the description, say what changes and why, and how you have checked it. Say what you have not been able to check.
5. Wait for `title` and `All checks`. If something fails, find out why; do not run it again until it passes by chance.
6. Squash and merge. It is the only way that is allowed, and the branch deletes itself.

Keep each pull request about one thing. AI agents: open it and leave the merge to the owner, unless they have asked you to do it.

## Releases

Merging into `main` starts `main.yml`:

1. The same checks again, on what has been merged.
2. The site and the Firestore rules are deployed.
3. `.github/next-version.mjs` reads the titles since the last tag. If there is something new, it makes the tag and starts `apps.yml`.
4. `apps.yml` builds the installers and the APK, publishes the release and sends the APK to the testers. The installers are built and tried by `installers.yml`, on Windows, macOS and Linux: that they start, that an older version updates itself to them, and that uninstalling leaves nothing behind. Pull requests go through the same file.

Installed apps on Windows, and the AppImage, update themselves from the release. macOS, `.deb` and Android only say that there is a new one. So a release reaches people within hours: there is no going back, only another version.

No keys are stored for deploying: Google Cloud trusts this repository's identity, only from `main` and from `v*` tags. The Android signing key is in the repository's secrets.

### The robot that follows Minecraft

`minecraft.yml` runs twice a day. When there is a new version of the game, it updates the tables, compares them with the game's own code (`Truth.java`), opens a pull request called `feat: Minecraft X`, starts the checks, merges it if they pass, and starts `main.yml`. What GitHub's own token does never starts other workflows, so the robot starts each one by hand: remember it if you rename or split any of them, or change which checks are required. What it cannot do goes in an issue for a person.

By hand: `node packages/core/scripts/minecraft/update.mjs`. It needs that version's Java, and `unzip`.
