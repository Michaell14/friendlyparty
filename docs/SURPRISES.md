# Surprises

Small mysteries and bonuses around the minigames. They live in the party and not in the games, so they work with all of them. The setting is called
"Surprises" and is off, some (usual) or lots.

## What there is
| | Before the game | During the game | With the results |
| --- | --- | --- | --- |
| **Pirate Broadcast** | The TV picture is hijacked: another game than the one voted for, no title, no rules, only who is on whose side. 6.5 s, no ready key and no practice | normal | Double points, and now the title is revealed |
| **Sealed Envelope** | An envelope lands on the desk | nothing | Opened after the winner is named: ×1, ×2 or ×3 (in half of all cases ×2), then the points come out |
| **Secret Mission** | Every phone shows its own side job: "Finish exactly 3rd", "Finish ahead of Zoe" | nothing | Who did theirs, one after the other, +4 each |
| **All In** | Every phone asks: play safe or go all in? Choosing counts as ready. The TV shows who has decided, not how | nothing | All in doubles this round's points for the better half and halves them for the rest |
| **Golden Antenna** | nothing, it is a surprise | It flies across the TV once for 6 s, and every phone shows a gold key. First tap gets it | +2 |
| **Split or Steal** | Before the vote: two players, one pot of 6, and the room gives advice. Both split: 3 each. One steals: takes it all. Both steal: nothing | | |

Two more are not drawn by lot. **Tonight's titles**: with every result each player gets a silly title for what they really did, unless surprises are off.
**The album**: the TV keeps pictures of the best moments, the finale shows them, and everybody can save them on their phone. They stay on the TV until the
finale, and the server forgets them with the next party.

## When
- **Some**: 1 or 2 in a party of 5 games, 2 or 3 in 8, 4 in 14, 6 in 22, and never two rounds running. **Lots**: 3, 5, 8 and 13.
- Never before the first game and, from 8 games up, not before the second either. Never in the last game, which counts more already.
- All kinds once in random order, then again. The same kind never comes twice running.
- Pirates only in the second half, and not with "Calmer picture". They only bring games that can be worked out with the thumbs (`canPirate`).
- No missions in games with secret roles or a secret card of their own, and no antenna in games where the TV shows something to read (`fitsGame`).

## Ground rules
- **They add laughs, not arguments.** One is worth 2 to 6 points, a win is worth 10. The better player still usually wins.
- **Choice before luck.** People enjoy a risk they picked and resent one that picked them.
- **Nobody loses points they already had.** Only what this round pays is ever at stake.
- **Help for whoever is behind is open.** One of the two in Split or Steal always comes from the lower half of the table.
- **One thing at a time.** A surprise replaces something on the screen, it never piles on top. Static is faint, changes at most 3 times a second and stands still
  in a calmer picture.

## Where it lives
The rules are in `src/shared/surprises.ts` (pure), the party side in `server/room.ts` under "surprises", the timing of the results in `src/shared/night.ts`, the
tests in `tests/surprises.test.ts`. `shell.twist` tells every screen about this round's surprise, `shell.duel` carries Split or Steal, and a `note` holds what
only one phone may know. `results.bonus` lists points on top; they are already part of `gained` and `score`. `results.titles` holds tonight's titles.

To see one, with `npm run dev:tools` running: `npm run bots -- --new --start --rounds 5 --n 5 --surprise envelope`

## Ideas for more
Betting on who wins the next game · two rivals who agree to play for 3 points · one extra rule for a game, such as giant heads or a mirrored picture · a pot that grows
every round and goes to the winner of one secret round · a phone call to all phones at once, first to pick up gets +2 · one goal for the whole party, opened in the finale ·
a bounty on whoever wins twice running · a hidden game that somebody has to find.
