# MineLens

MineLens files every Minecraft Java screenshot with its coordinates, recognises the structures, ores, mobs and spawners in it, and pins them on a map painted with your seed's biomes. On your computer, your phone and the web, in English and Spanish.

**[minelens.bilibc.me](https://minelens.bilibc.me)** · [Download for Windows, macOS, Linux and Android](https://minelens.bilibc.me/#download) · [All releases](https://github.com/BiliBC034/MineLens/releases)

## What it does

1. It waits in the system tray and notices when Minecraft opens, with any launcher.
2. When you press F2, it reads the new screenshot:
   - **Coordinates.** With F3 open, it reads the position, dimension, direction, biome and version by comparing the game's own font pixel by pixel. There is no AI in this step, so it never makes a number up. It knows the classic F3 screen, from 1.18 on, and the one with panels of 26.4.
   - **World.** It comes from the game's log. For your own worlds it also reads the seed; for a server, you type it in.
   - **Structure.** [Intern-Decision-2B](https://huggingface.co/internlm/Intern-Decision-2B), an open model that chooses between options, picks one of the 27 in the catalogue. With a seed, its answer is weighed against the places where the game can have put each one.
   - **Ores, mobs and spawners.** The same model looks for them in two rounds. It takes longer, so it waits until you close the game. It is wrong more often than with structures, and everything can be corrected by typing.
   - **Biome.** The one on F3, or else the one that the seed grows at those coordinates.
   - **Description (optional).** The same model writes a sentence about what is in the picture, told what is already known of it. It is off until you turn it on.
3. It uploads a compressed copy to your account, if you want one. The original PNG is never moved or deleted.

The AI runs on your computer with [llama.cpp](https://github.com/ggml-org/llama.cpp): on the processor while you play, and on the graphics card when you do not. The first time it downloads 2.7 GB. No picture is ever sent to an AI service.

Once you have been to a place, or rescued that animal, tick it off as done: it can be hidden from the map, or listed apart.

### Sharing

- **A whole world.** Start an album and invite people with a link. Each person joins with their own world, and everybody's screenshots show up together in the gallery and on the map. Anybody in the album can tick places off as done. If you already have that world or server, MineLens notices and offers to add your screenshots.
- **One screenshot.** A public link that opens without an account, and that you can withdraw.

### The seed

MineLens repeats the arithmetic that the game uses to decide which biome grows where, and in which chunk each structure can start. Asked about 13,500 points of three seeds, it agrees with the game's own code on 99.97% of them. It works from 1.18 on. It confirms what you have already seen; it does not tell you what you have not found yet. Strongholds follow another rule and are not checked.

### Privacy

Your screenshots can only be read by your account, except what you choose to share. In Settings you can download everything we keep, delete the account with all of it, or clean one device. The [privacy policy](https://minelens.bilibc.me/privacidad) says what is kept and where.

### Known limits

- The AI does not run on Macs with an Intel processor.
- The installers are not signed with a paid certificate, so Windows and macOS warn the first time.
- It lives on Firebase's free plan: there is room for about 4,000 screenshots in all.

## The code

| Folder | What is in it |
|---|---|
| `packages/core` | F3 reader, seed, biomes, catalogues with their icons, texts, sharing, and the types that everything uses |
| `apps/desktop` | Desktop app (Electron): notices the game, runs the AI, syncs and updates itself |
| `apps/ui` | The interface (Svelte), the same on the web, the phone and the desktop, and the landing page |
| `apps/mobile` | Android app (Capacitor) |
| `firestore.rules` | Who can read and write: each account its own, and what is shared with it |
| `test` | Tests of the rules, of syncing, and of every button on every platform |

You need Node 24 and, for the tests that use the Firebase emulators, `firebase-tools` and Java 21.

```bash
npm install
npm run desktop      # opens the desktop app
npm run check        # types
npm test             # unit tests
npm run test:rules   # access rules and syncing, against the emulators
npm run test:e2e     # the site in Chrome and the desktop app, button by button
npm run dist         # installer for this system
```

## Contributing

Pull requests are welcome. [AGENTS.md](AGENTS.md) explains how the code is organised, how to make a change and how to open a pull request, for people and for AI agents alike. In short: branch off `main`, add tests, and give the pull request a title like `feat: …` or `fix: …`. Once every check passes and it is merged, the site is deployed and a new version of the apps is published without anybody doing anything else.

Found a problem? [Open an issue](https://github.com/BiliBC034/MineLens/issues).

## New versions of Minecraft

Twice a day a [workflow](.github/workflows/minecraft.yml) looks for a new version of the game. If there is one, it reads the biomes, structures and names from the game's own files, asks the game's code about thousands of points and compares the answers with ours. If they agree, it opens a pull request that merges itself and publishes the app. What is left for a person goes in an issue.

## Licences of third parties

Intern-Decision: Apache 2.0. llama.cpp: MIT. VT323 and Schibsted Grotesk: OFL.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
