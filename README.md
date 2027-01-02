# Friendly Party

Party games for 4 to 8 friends in one room. One big screen shows the game, and everybody's phone is the remote. No app, no account.
It was friendly when we started.

![Lobby: seven characters on the big screen, next to a code for the phones](docs/pictures/lobby.jpg)
![A game: two teams paint a museum floor on the TV, and the phone shows a stick and two keys](docs/pictures/play.jpg)
![Four of the 98 games: ducklings in a bathtub, two rafts on a river, a swinging boat and a cake at night](docs/pictures/games.jpg)

There are 98 minigames: races, brawls, quizzes, drawing, bluffing, music. Most take about a minute, and no two look alike.
[All of them in one list](docs/GAMES.md).

## Start it on a laptop
1. Install [Node.js](https://nodejs.org), the version marked "LTS" (22.12 or newer).
2. Open a terminal in this folder. Type `npm install` and press Enter. This is needed once.
3. Type `npm start`. The first start prepares the game for a minute; after that it takes a second.

The terminal then shows two addresses. Open the first one in a browser on the laptop and connect the laptop to the TV, if you have one. Phones have to be in the same
Wi-Fi. To stop, press Ctrl+C in the terminal. How to find the terminal, and what to do if a phone cannot connect: [docs/HOSTING.md](docs/HOSTING.md#at-home).

## Play
1. On the big screen choose **Start a party**. A code appears.
2. Everybody points their phone's camera at it, or opens the address and types the four letters. Then they pick a character and a name.
3. Whoever came first is the host: they have the crown, and only they can change the settings and press **Start the show**.

Before each game everybody votes for one of three. Then the rules are on the big screen, and beside them runs the game: everybody
practises right away on their own phone, and nothing counts yet. When all have pressed **Ready**, it begins. Each game gives points, the last one counts more, and
the evening ends with prizes and a podium.

- **Fewer than four people?** The computer plays the missing ones.
- **No phone, or no TV?** A laptop can be both: choose "Play on this computer" in the lobby, or open the address on another laptop and type the code.
- **Somebody is late or has to go?** People can join at any time and play from the next game. For whoever leaves the computer plays on until they are back.
- **Pause, skip a game, end the party:** in the menu at the top right of the host's phone.
- **Somebody else should be the host?** The host taps that player in the lobby and chooses **Make host**. If the host leaves, the next player takes over.

## Which devices
| | |
| --- | --- |
| Phones and tablets | iPhone and iPad with iOS 15.4 or later (an iPhone 6s will do), Android with Chrome 100 or later, or another browser of its age |
| Laptops | Chrome, Edge, Firefox or Safari from 2022 or later |
| The TV's own browser | Samsung and LG sets from 2022 on. A laptop on the cable is the safer choice: some games ask a lot of the graphics chip |

Older ones may show the page, but nobody checks them. The build stops when code needs more than this: `src/shared/browsers.ts`.

## Settings
In the lobby, on the host's phone. Before anybody has joined: at the bottom left of the big screen.

| | |
| --- | --- |
| Length | 5, **8**, 14 or 22 games: about 13, 19, 35 or 55 minutes. Long parties take breaks |
| Who picks | **Everyone votes**, the TV shuffles, or whoever has the fewest points |
| Games | Action, Skill, Brain and Creative, each on or off (**all on**). The family filter bleeps rude words (**on**) |
| Surprises | Off, **some** or lots: sealed envelopes, secret missions, the odd pirate |
| CPU players | How many, and easy, **normal** or hard |
| Channel guide | All games with their rules, and a search: just start typing. Start a single one from here, or from the host's phone under “Just one game” |
| Calmer picture | No shaking and no flashing (**off**) |
| More time | For voting, reading and writing (**off**) |

What is set at the start is in **bold**. Everybody can also switch on easier controls for themselves: in the menu on the phone, under Comfort.

## Put it online
For a permanent address, or friends in other places: [docs/HOSTING.md](docs/HOSTING.md) compares the ways, from free to a few dollars a month, step by step.

## For developers
TypeScript throughout. The server runs the rules of every game and sends the state to the screens, which only draw it. Parties live in memory; there is no database.

| | |
| --- | --- |
| `src/games/<name>/` | One folder per minigame: `meta.ts` (title, instructions), `logic.ts` (the rules, on the server), `view.ts` (the picture) |
| `src/shell/`, `src/phone/` | Everything around the games: big screen and laptop, phone |
| `src/engine/`, `src/ui/`, `src/controller/` | Drawing, sound, connection; buttons and pictures; what a phone can be in a game |
| `src/content/`, `src/characters/` | Questions, prompts and sayings; the cast |
| `src/shared/`, `server/` | What both sides agree on; the party server |
| `scripts/`, `dev/`, `tests/` | Tools, pages for trying things out, tests |

| Command | |
| --- | --- |
| `npm run dev` | The game at http://localhost:3000, following every edit |
| `npm run dev:tools` | The same at http://localhost:5199, where the tools below look for it |
| `npm run bots -- KRTX --n 5` | Five fake phones join party KRTX |
| `npm run shot -- hot-spud --at 5,20` | Pictures of a game, in `.shots/` |
| `npm run sim -- hot-spud` | Plays a game many times without a picture: fair, how long, how heavy? |
| `npm run games` | All games with players, controls and length. With `-- --write`: brings `docs/GAMES.md` up to date |
| `npm run soak -- --games hot-spud` | A real server, a real TV page and a real phone page play it and watch for errors |
| `npm run check` | Types and all tests, before every commit |
| `npm run build` | The finished game, in `dist/`. Needed after every change before `npm start` shows it |

`shot` and `soak` drive a real browser: `npm install --no-save playwright`, then `npx playwright install chromium`. They also use [ffmpeg](https://ffmpeg.org).

**To add a minigame**, make a folder with those three files. It is found by itself and turns up in the vote, in the channel guide and in the tests. What makes a good
one, and what the engine offers: [docs/GAME_GUIDE.md](docs/GAME_GUIDE.md).

**To test**, [docs/TESTING.md](docs/TESTING.md) goes from a few seconds to a whole evening with real pages and real phones.

More to read: [pacing](docs/PACING.md) · [screens and controls](docs/UX.md) · [look](docs/ART_BIBLE.md) · [sound](docs/AUDIO.md) · [surprises](docs/SURPRISES.md)
· [who can play, and what is still hard for whom](docs/ACCESS.md)

## Licence
The game has no licence yet: that is for its owner to choose. Fonts, libraries and other borrowed work are listed in [CREDITS.md](CREDITS.md).
