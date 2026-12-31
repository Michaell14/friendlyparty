# Surprises

Ideas for mysteries and bonuses around the minigames. Status: 1, 2, 3, 8, 9, 12, 15 and 21 are being built, the rest
are ideas. Always there: the last game counts double, and the finale hands out up to three bonus prizes of 5 points.

Ground rules, so that surprises add laughs and not arguments:
- They live in the party around the games, so all of them work with every game. Only the Golden Antenna needs help from a game.
- One surprise at most per round, about every third round (3 in a party of 8, 6 in a marathon), never two of the same kind in a row, never at the
  start or in the last game. Pirates only in the second half. With the setting "lots" surprises may follow each other directly; that is what it is for.
- One surprise is worth 2–6 points, a win is worth 10. The better player still usually wins; the player in last place gets the better odds.
- Nobody loses points they already had, except in a duel both sides agreed to.
- Setting "Surprises": off, some (default), lots.

## Before a game
1. **Pirate Broadcast** – static, a hijacked picture, and a game starts with no title and no instructions. Work it out as you play. Double points.
2. **Sealed Envelope** – an envelope lies on the desk during the game and is opened with the results: ×1, ×2 or ×3 points for this round.
3. **Secret Mission** – your phone alone gives you a side job: "finish exactly 3rd", "beat Zoe", "finish right behind the winner". +4, revealed afterwards.
4. **Viewers' Vote** – everyone secretly bets on who will win the next game. Right guess: +2. Betting on yourself: +3.
5. **Grudge Match** – the two players closest in the table are declared rivals. Whoever places higher takes 3 points from the other, if both accept.
6. **Viewer Complaint** – everyone votes who gets a handicap for the first ten seconds: huge head, reversed stick, tiny legs. Never the player in last place, never the same one twice running.
7. **House Rules** – one extra rule for this game: everything a quarter faster, giant heads, mirrored picture, only a spotlight.
8. **All In** – choose on your phone before the game: play safe, or risk it. All In doubles this round's points for the top half and halves them for the rest.

## During a game
9. **Golden Antenna** – once per game, at a random moment, a golden antenna drops into the arena: +2 party points for whoever grabs it, whatever the result.
10. **Rolling Jackpot** – a pot in the corner of the screen grows by 2 every round. In one secret round the winner takes it all (at most 12).

## Between games
11. **Mystery Boxes** – three boxes, last place picks first: +6, +3, a shield, a swap of the next game, or a rubber chicken worth 1 point and a hat for the rest of the night.
12. **Split or Steal** – two players share a pot of 6 and choose in secret while the room gives advice. Both split: 3 each. One steals: takes it all. Both steal: nobody gets anything.
13. **Caller Number One** – Cathy's phone rings on every phone at once. First to pick up gets +2. Sometimes it is a wrong number and picking up costs you your next emoji.
14. **Remote Control** – the player in last place gets a one-use button to press whenever they like: choose the next game, double their own points, or reroll the vote.
15. **Tonight's Titles** – with the results everyone gets a ridiculous title for what they really did: "Fell off six times, landed once".

## All night
16. **Season Contract** – at the start everyone secretly gets one goal for the whole party ("come 2nd three times"). +6, opened in the finale.
17. **On Fire** – win two games in a row and your character plays the next one in gold, with a +3 bounty for whoever beats them.
18. **Channel 00** – a hidden game that is never listed. It only comes up when somebody finds the secret on the home screen.
19. **Rivalry Watch** – the show remembers who keeps beating whom. Cathy brings it up ("Marcus has lost to Zoe four times. Coincidence?"), and ending a streak earns +2.
20. **Set Decoration** – drawings and answers made tonight come back: as posters in the studio, on the crowd's signs, in the finale.
21. **The Album** – the TV takes a picture at the best moments (photo finishes, falls, stolen wins). The finale opens it as an album with captions, and everyone can save it on their phone. Costs the server nothing: the pictures never leave the screen until somebody saves one.

## Why these
- **Choice before luck.** People enjoy a risk they picked and resent one that picked them. So most surprises ask a question, and pure luck stays small.
- **Close calls are told, not hidden.** Results say by how little ("0.2 seconds behind Zoe") and come out one place at a time.
- **Tension, then a breath.** Normally never a surprise directly after a surprise; results and votes stay calm.
- **The end is what people remember.** Album, titles, contracts and jackpot all pay out in the finale.

## How it works (first eight: 1, 2, 3, 8, 9, 12, 15, 21)
The rules live in `src/shared/surprises.ts` (pure), the party side in `server/room.ts` ("surprises"), tests in `tests/surprises.test.ts`.
`shell.twist` tells every screen what this round's surprise is, `shell.duel` carries Split or Steal, `note` (engine/net.ts) holds what only this phone
may know. `results.bonus` lists points on top; they are already part of `gained` and `score`. `results.titles` holds tonight's titles.

| | Instructions | Game | Results |
|---|---|---|---|
| Pirate | TV: hijacked picture, no title, no rules, who is on whose side, "double points". Phone: the same static. 6.5 s, no ready key | normal | "Double points"; now the title is revealed |
| Envelope | an envelope lands on the desk, sealed | nothing | opened after the winner is named: ×1, ×2 or ×3, then the points come out |
| Mission | TV: "Everybody has a secret mission". Phone: the mission, only there | nothing | who did theirs, one after the other, +4 |
| All In | TV: who has decided, not how. Phone: two big keys, safe or all in; choosing counts as ready | nothing | who went all in, and what it did to their points |
| Antenna | nothing: it is a surprise. Never in a quiz, word, puzzle, drawing or social game: it would fly over the question | TV: a golden antenna flies across once for 6 s. Phone: one gold key above the controls. First tap gets it | +2 |
| Duel | own phase before the vote: two chairs, one pot of 6, the room gives advice; then both cards turn over | | |

Rules for the look: one thing at a time gets the attention. The surprise replaces something on the screen, it never piles on top. No flashing: static is
drawn at low contrast and changes at most 3 times a second; with reduced motion it stands still. Everything that is only fun can be skipped by the host.
Try one: `node scripts/party-bot.mjs --new --start --rounds 5 --n 5 --surprise envelope` against the dev server.
