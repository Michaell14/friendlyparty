# Credits and licences

**The game itself** (code, characters, pictures, texts, sounds and music made for it) has no licence yet. Which one it gets is for its owner to decide;
until then all rights are reserved. To allow others to use it, add a file called `LICENSE`. [choosealicense.com](https://choosealicense.com) explains the usual ones.

**The work of others** below may be used in free and in paid products. In return most of it wants its notice passed on. That happens by itself: the game serves
all notices at `/licences.txt`, and `node scripts/licences.mjs` writes that file again after a library was added or replaced.

| What | Where it is used | Licence |
| --- | --- | --- |
| Fonts Gabarito, Bagel Fat One | everywhere (cut into smaller files by `scripts/fonts.py`, which their licence allows) | SIL Open Font License 1.1 |
| Fonts Bangers, Cabin Sketch, Creepster, Gochi Hand, Monoton, Press Start 2P, Rye, Share Tech Mono | single minigames | SIL Open Font License 1.1 |
| Font Special Elite | single minigames | Apache License 2.0 |
| [Preact](https://preactjs.com) and Preact Signals | menus and phone pages | MIT |
| [three.js](https://threejs.org) | 3D games | MIT |
| [ws](https://github.com/websockets/ws) | connections on the server | MIT |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase | the code in the lobby | MIT |
| [an-array-of-english-words](https://github.com/words/an-array-of-english-words) | the dictionary of Word Bomb, on the server | MIT; the list behind it ([Letterpress](https://github.com/lorenbrichter/Words)) is CC0 |
| [Natural Earth](https://www.naturalearthdata.com), by way of [world-atlas](https://github.com/topojson/world-atlas) | world map | public domain; world-atlas: ISC |
| Soundfonts FluidR3 GM by Frank Wen and MuseScore General by S. Christian Collins and others | instruments in the music and in some effects | MIT, parts public domain or CC0 |
| [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice model, with [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | the announcer's lines and some voices in the crowd, recorded in advance. Neither is part of the game | Apache License 2.0; MIT |

Only needed to build and test the game, never sent to players: Vite, Vitest, TypeScript, topojson-client and their type packages (MIT, Apache 2.0, ISC).
Everything else you see and hear was drawn, written or computed for this game. There are no stock pictures and no recordings by others in it.
