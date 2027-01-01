# Pacing

How long, loud and busy a party is, and why. **Fact**: a source says it. **Measured**: counted with computer players or a small simulation; people will
differ. **Judgement**: our choice, to change when real evenings disagree. **†**: read once, not double-checked. Sizes, texts and controls are in [UX.md](UX.md).

## 1. What matters
1. **Swing between loud and quiet.** Fact: [Left 4 Dead](https://cdn.fastly.steamstatic.com/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf) holds a peak 3 to 5 s, then stays calm for 30 to 45 s. In Fall Guys a brutal round every time ["would just be exhausting"](https://gamedeveloper.com/design/q-a-designing-for-seasons-in-bumbling-platform-royale-i-fall-guys-i-).
2. **Gaps are short, then quiet enough to talk.** Fact: tempo was the [main criticism](https://iwataasks.nintendo.com/interviews/wii/wiiparty/0/2) of Wii Party inside Nintendo. Among Us dropped its constant crisis: ["too stressful"](https://nintendoeverything.com/innersloth-reveals-how-among-us-changed-during-development-and-more/), no time to talk.
3. **One task at a time, in a few words.** Fact: that is [Jackbox's own rule](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack). Fall Guys: what three words cannot explain [is too complex](https://gamesbeat.com/fall-guys-ultimate-knockout-how-mediatonic-crafted-a-cute-battle-royale/).
4. **Big effects only for big moments.** Fact: with 3,018 solo players, [no effects and extreme effects](https://doi.org/10.1016/j.entcom.2020.100359) both did worse than medium and high.
5. **Nobody just waits.** Fact†: Fall Guys rounds were built to be [as good to watch as to play](https://gamepur.com/?p=84813).
6. **The result stays open, honestly.** Fact: 69 % chose to replay the game they [won narrowly](https://medicalxpress.com/news/2014-09-possibility-defeat-suspense-uncertainty-players.html). Help whoever is behind; [slowing the leader feels unfair](https://techandpeople.github.io/downloads/2024_chi_balancing.pdf) (16 people).
7. **A good average, one real peak, a clean ending.** Fact: in [174 results](https://ideas.repec.org/a/eee/jobhdp/v170y2022ics0749597822000334.html) these shaped memory; length hardly did. More games do not make a better memory.

## 2. The clock
The times are in `TIMINGS` in `server/room.ts`, the breaks in `src/shared/breaks.ts`, the finale and the results in `src/shared/night.ts`.

| Moment | How long | Why | How sure |
| --- | --- | --- | --- |
| Vote | Up to 16 s, then 2.8 s for the winner. One vote missing: 5 s more at most | Do not [wait for one absent player](https://steamcommunity.com/app/331670/discussions/0/611698195168609949) | Judgement |
| Instructions | Until all are ready, 45 s at most. Most are ready: 10 s more at most. Game played before: 20 s | Players [ask to skip](https://www.jackboxgames.com/blog/responding-to-your-questions-from-the-jackbox-customer-survey); newcomers need time | Fair |
| Practice | Starts by itself 2.4 s into the instructions, beside the rules, for everybody. Begins again when it is over, fast games after 20 s. Writing and drawing: 16 to 20 s instead of 36 to 75. Buys no extra time | As in [Super Mario Party](https://www.mariowiki.com/Super_Mario_Party): practice is part of the instructions, not a button. When all are ready, the game begins, and the TV and every phone say that now it counts. Whoever is out early gets another go | Fair |
| Countdown | 3.6 s | Short, always the same | Judgement |
| Fast games | 45 to 75 s, 90 s if split into rounds or for chasing | Mario Party: mostly [30 s](https://www.mariowiki.com/Category:Mario_Party_Superstars_minigames). Fall Guys cut two chases [to 90 s](https://www.pcgamer.com/fall-guys-patch-notes/) | Fair |
| Quiz, puzzle, luck | 45 to 125 s | Several short questions | Judgement |
| Writing, drawing, talking | 60 to 170 s. Writing time is 1.5 times the real need and ends when all are done | One team's [60 to 90 s test](https://blog.playstation.com/2017/02/02/use-your-words-is-a-party-game-for-funny-people-and-their-unfunny-friends/) | Fair |
| Out of a game | At most 10 s with nothing to do, 30 s in total | Principle 5 | Judgement |
| Results | 8.5 s, with a surprise as long as it takes to tell. Nothing new in the last 3 s | Time to gloat | Judgement |
| Standings | 7 s, or 5 s in long parties if nobody moved | All movement ends at 3 s | Judgement |
| Break | 90 s after game 7 of 14, and after 7 and 15 of 22. The host can skip it or add a minute | [Walking beat sitting](https://blogs.bmj.com/bmjopensem/2021/08/02/a-peek-behind-the-study-with-joanne-difrancisco-donoghue/) on one thinking test (21 people) | Judgement |
| Finale | The winner after 15 s without prizes and 31 s with three, the table 8 s later, then the photos. Every moment can be skipped | Principle 7 | Fair |
| Whole party | 5, 8, 14 or 22 games: about 13, 19, 35 or 55 minutes. 8 is the usual one | [52 of 58 Jackbox games](https://www.jackboxgames.com/games/packs/the-jackbox-party-pack-1) say 15 to 20 min | Fair |

**The last game counts more**, so that the evening is still open when it starts: double with 5 and 8 games, three times with 14, four times with 22. Measured with six
players of made-up skill: if it counted once, the leader would already be safe in 7 to 16 % of parties with 8 games, 24 to 42 % with 14 and 41 to 61 % with 22.
The factors bring the long ones down to 8 to 23 % and 12 to 31 %.

**More time** makes votes, instructions and writing half as long again. When surprises come: [SURPRISES.md](SURPRISES.md).

## 3. Order of games
All judgement; the rules are in `src/shared/lineup.ts`. Each game gets two marks. **Noise**: 3 action, race, sport, rhythm; 2 reflex, luck; 1 the rest.
**Words**: 3 writing, drawing, talking; 2 quiz, puzzle; 1 the rest. A game may correct its own in `meta.ts`. If too few games are left, the last rule goes first.
1. First game: noise 2 or 3, words 1, up to 75 s, not one against all.
2. Last game: free-for-all or teams, words 1 or 2, 50 to 90 s, not luck.
3. After two games with noise 3, none. After one, the vote offers at least one with noise 1.
4. Words 3 at most once in four games, and never two games in a row with words 2 or 3.
5. Never two team games in a row; one against all at most every third game; in any four games at least one with team-mates.
6. 120 s or more: only in the middle half, never twice running.
7. Never four 2D or four 3D in a row; every vote offers both.
8. In the vote, what has not stood in one tonight comes first. No game should turn up in every evening: with 8 games the most frequent ones stand in about half of them.
9. Games this group has not seen come first, earlier parties included.

## 4. Limits for sound and motion
| | Limit | Basis |
| --- | --- | --- |
| Flashes, everything added up | At most 3 in any second, 0.36 s apart, never for longer than 5 s, no full-screen pure red | Fact: [TV safety rule](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.1702-3-202311-I!!PDF-E.pdf) |
| Bold stripes, sunbursts | Faint, or under 20 % of the picture | Fact: [Xbox 118](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118) |
| Shake (1 = about 20 of 1920 px) | Hit 0.3 for 0.25 s; big moment 0.7 for 0.5 s; once a game 1 for 0.8 s. At most one a second | Judgement; no source has a number |
| Things at once | One big thing; 12 sounds, voice and stings never cut; from 6 players 30 % fewer particles | Judgement |
| Loudness | −23 LUFS, give or take 2, over half an hour; peaks under −1 dB | Fact: [WHO/ITU advice](https://www.itu.int/dms_pub/itu-t/opb/joint/T-JOINT-WHO-2025-1-PDF-E.pdf) |
| Music under the voice | At least 10 dB lower | Fact: [22 listeners](https://cris.fau.de/publications/234640600) |
| Quiet moments | Last 3 s of the results, and all talking games: music clearly lower | Judgement |
| Camera | Moves take 0.8 s or more; no spinning, no first person | Fact†: [watchers felt sicker than players](https://www.ieda.ust.hk/dfaculty/so/pdf/Guo-et-al-2013-EHF2013.pdf) (12 people) |

The effects in `src/engine` enforce flashes, shake, sounds and particles by themselves. Blinking objects inside a game they cannot see: count those yourself.

**Calmer picture** (in the settings, or the device's own "reduce motion") removes shake, flashes, blinking, camera sway, moving backgrounds and pirates and halves the
particles. Rules and speed stay. [Xbox](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117) and [Jackbox](https://jackboxgames.com/blog/accessibility-features-in-the-jackbox-party-pack-10) offer the same.

## 5. Does it work? Sheet for one observer
- **Each game:** seconds to the first laugh; how often "what do I do?"; are knocked-out players watching, or on another app?
- **Between games:** talking to each other, or staring and waiting? Who presses "skip"?
- **All evening:** when does somebody reach for the volume, look away or leave the room?
- **At the end, alone, on paper:** sound, motion, length: too little, right, too much? Again with these people? Next day: how tired?
- **It works if** (judgement) at most one person per game is lost, nobody turns the sound down, and most say "again".

## 6. Where the evidence is thin
- Nobody has measured fun, noise or tiredness through an evening like this. Most of the above comes from makers' interviews, solo games and laboratories.
- No source gives the right seconds for votes, results, breaks or shake, or shows that the order of games matters.
- Loudness was calculated, not recorded. Flashes need a proper test tool on recorded games, and passing never makes a game safe for everyone.
