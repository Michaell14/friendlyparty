# Testing

Eight tools, from fast to real. Use the cheapest one that can answer your question. `shot`, `late`, `ties` and `party-bot` talk to `npm run dev:tools`, which has to be running;
`shot`, `late`, `ties` and `soak` also need a browser and ffmpeg, installed once as the [README](../README.md#for-developers) says.

| Question | Tool | Takes |
| --- | --- | --- |
| Do the rules hold for every game? | `npm test`, for one game `GAME=<id> npx vitest run` | seconds |
| Is it fair, how long is it, how big are its messages? | `npm run sim -- <id> --n 30` | seconds |
| Does every seat win equally often? | `npm run sim -- <id> --n 500 --players 8 --seats` | a minute |
| How does it look? | `npm run shot -- <id> --players 8 --at 0,4,12,25` | seconds |
| Does a TV that is reloaded in the middle show the same? | `npm run late -- <id>`, then look at `.shots/late/<id>.jpg` | 15 s a game |
| Is everybody celebrated when two or three win together? | `npm run ties -- <id>`, then look at `.shots/ties/<id>.jpg` | 10 s a game |
| How does it feel? | `node scripts/party-bot.mjs KRTX --n 5`, and your own phone in the sixth seat | an evening |
| Does it survive a real party? | `node scripts/soak.mjs --games <id>` | 90 s a game, 20 s in a full run |
| What does a party cost to host? | `npm run load -- --rooms 20` | 3 minutes |

## The soak
It builds the game, starts a real server and opens a real TV page and a real phone page (375×667). A scripted thumb taps, drags and types on whatever
controller is on the phone; bots take the other seats. Both pages stay open from the first game to the last, because leaks only show that way.

```
node scripts/soak.mjs --games hot-spud,pin-drop              # your game, and one more to see what it leaves behind
node scripts/soak.mjs --games all --fast 2 --parallel 2      # everything: about half an hour on 4 cores
node scripts/soak.mjs --games all --practice 5 --parallel 2  # only the practice beside the rules, five seconds of each: about ten minutes
```
`--players 8` · `--skip a,b` · `--repeat 2` plays the list again · `--fast 3` runs every clock three times as fast, the rules notice nothing ·
`--build dir` keeps the build for the next run · `--url http://…` tests a server that is already running
(a finished build does not say who holds what, so `TV memory` and `slow rules` are left out there) · `--out dir`, default `.shots/soak`.

The exit code is 1 if anything is wrong. The folder then holds `report.txt` (the table), `report.json` (everything measured), a picture of
the instructions, the middle and the end of each game and one of the phone, and `sheet-01.jpg` and so on with ten games each (without the instructions, those are
`<game>-card.jpg`). **Look at the sheets.** A wrong word, an empty stage or a name over a face raises no alarm.

| Alarm | Means | Limit |
| --- | --- | --- |
| `TV error`, `phone exception`, `server log` | Something was written to a console. Warnings count | none allowed |
| `never starts`, `never ends`, `hard stop` | No first frame, no finish, or only the time limit ended it | `maxTime` in `meta.ts` |
| `dead controller` | Nothing to press for too long, on the phone page or for a bot | 20 s of game |
| `phone controller`, `phone covered`, `phone icon` | Wrong controller, a key under something or off the screen, an icon nobody has drawn | 3 s |
| `frozen picture`, `empty picture` | The TV stood still or had no contrast, score strip not counted | 9 s |
| `big message`, `traffic` | Too much for a weak Wi-Fi, before compression | 8 KB a message, 60 KB/s, first snapshot 60 KB |
| `slow rules` | Average time of one tick | 0.7 ms |
| `TV memory`, `TV leftovers` | The game is over and its canvases or elements are still there | 12 MB |
| Pages that get heavier | Elements, listeners, timers, canvases, shapes, sounds or memory climb from game to game | see `LIMITS` |

## Reading it
- **Who made it?** `weights[].tv[].why` in `report.json` names the game and the function behind every canvas, shape and timer that stayed.
- **A cache or a leak?** Run the game with `--repeat 3`. A cache stays level from the second round on, a leak grows with every rematch.
- **Sprites of one game** belong inside `create()`. Kept beside it in the module, they stay until the TV is switched off; if it must be, empty it in `dispose()`.
- **Frames per second mean little here.** Without a graphics card 3D games run at 2 to 20, so the soak lowers the quality after the opening. Words that pile
  up and name tags caught half open come from that. Judge smoothness on a real laptop.
- **Bots play badly.** Games where people drop out end early. That says nothing about balance; `npm run sim` does.
- **Seen with `--fast`?** Confirm it once without before you change a game.

## Before a release
1. `npm run check`
2. The soak over all games with 4 players, then with 8 for the crowded ones. Both must end with exit code 0.
3. All sheets looked at, by a person.
4. `npm run load`, compared with the numbers in `docs/HOSTING.md`.
5. One party with real people, a real TV and the oldest phone in the house.
