# Screens and interaction

How our screens stay fun and good to look at, without tiring people or making them want to leave. For everyone who builds a screen or a minigame.
How long and how loud a party is, and what comes in which order: [PACING.md](PACING.md). Colours, characters, drawing: [ART_BIBLE.md](ART_BIBLE.md).

**Fact**: a source says it; the tag (J1, C5 …) leads to the list in part 4. **Weak**: a source says it, but it is one review, one maker or very few people.
**Ours**: our own number, sensible but untested; change it when real evenings disagree. **Measured**: counted in our code or screenshots on 31 Dec 2026.
`u` is 1/1920 of the picture width. Phone sizes are CSS pixels. Stricter than older texts here: small Gabarito text on the TV (30u, ART_BIBLE says 28)
and the length of instructions (two short lines; `src/shared/types.ts` allows three sentences).

## 1. In short
1. **One place to look.** Every phase has one home screen, TV or phone (table in 2.2). In play, nobody has to look back and forth more than 3 times a minute.
2. **Few words.** In play at most 3 words at once. Instructions: the goal in at most 8 words, then at most one more line of 8.
3. **Readable from the sofa.** On the TV: 50u for what you need, 40u for what is nice to know, never under 30u. Contrast at least 4.5 to 1.
4. **One thing moves.** At most one moving thing on a screen people read, at most two areas on any other. One big effect at a time.
5. **Every press gets an answer** within 100 ms, to the eye and to the ear. A buzz is only ever an extra.
6. **Joining takes 2 taps and 15 seconds.** No app, no account, no permission question. A late guest finds the code within 10 seconds of asking.
7. **Nobody loses their place.** A phone that wakes up is back in 3 seconds with 0 taps. If that fails, one big button says what to do.
8. **You find yourself in 2 seconds.** Colour, shape and name, in every game, and 2 to 3 seconds of harmless moving before it counts.
9. **Nobody sits idle.** At most 10 seconds with nothing to do and 30 in a whole game (PACING). At most 25 seconds without a reason to touch the phone.
10. **Staying and leaving are both easy.** The next party is 2 presses away, so is the way out. No tricks, no guilt, no making fun of whoever is last.

Numbers without a tag further down are ours.

## 2. Rules per place

### 2.1 Home and joining
- Home offers two choices, "Start a party" and "Join with a code", and says in one line that this is a game, for how many people and on which devices.
- **QR code:** a phone reads it from about 10 times its width (Fact, J1). On a 55-inch TV that means, for the dark part: 210u from 1.3 m, 300u from 1.9 m, 400u from 2.5 m.
  Lobby: 400u until 4 people are in, then 300u. A code is only worth showing where it stays 15 seconds or longer.
- **Typed code:** always beside the QR code, never instead of it. On a 13-inch laptop even 300u only works from half a metre, and some people find QR codes hard (Fact, J2).
  Letters only. In a study with 19 people 13 % of typed codes had a mistake, nearly always one character (Fact, J3): keep what was typed and let people fix that one letter.
- Code and address (42u or more) stay on the TV while voting, in the results and in the standings. QR and code also in the pause menu and in breaks.
- **Coming in:** name already filled in, one tap to accept it. No error for an empty name. The keyboard opens only when somebody taps the field.
- **Loading:** something on screen in 1 second, the name in 3. Slow connection: say so after 2 seconds, offer "Try again" after 5. A page that fails to load never stays blank.
- **Size:** phone page up to 300 KB, TV up to 1 MB until the code shows, first game up to 5 MB. Smaller downloads go together with more people reaching the game (Weak, J4).
- No countdown while people join. Say by name who can press Start: "ZOE starts the show" (Weak, J5).

### 2.2 TV
| Phase | Home screen | The other screen |
| --- | --- | --- |
| Lobby | TV: code, who is here | Phone: my name and character |
| Vote | Phone: three cards | TV: the same cards, who has voted, time left |
| Instructions | TV: goal and picture | Phone: my control and "Ready" |
| Play | TV. Writing, drawing and secrets: phone | Phone: only the control. TV during writing: who is done |
| Results, standings, finale | TV | Phone: my own result, never before the TV shows it; reactions |
| Break | TV: time left, standings, QR and code | Phone: the same time; the host can skip or add a minute |

- Every look from one screen to the other costs about 1.8 seconds (Fact for maps, H1). So never put something to read on the phone while the TV can hurt you.
  If it must be, freeze the TV or slow it down for 3 seconds.
- To move all eyes to the phone, play a sound **from the phone**: eyes followed in about half a second. An icon on the TV took 1 to 1.5 seconds and 39 % missed it (Fact, C1, 18 people).
  Start the clock 1.5 seconds after such a signal.
- **Text sizes.** Use only these. Test: stand 1 metre from a 13-inch laptop.

| What | Size | Font |
| --- | --- | --- |
| Screen title | 74u or more | Bagel Fat One |
| Needed to play or decide: goal, choices, time, who won | 50u or more | either |
| Nice to know: names under characters, address, round | 40u or more | Gabarito |
| Labels and decoration, nobody misses anything without them | 30u (Gabarito), 28u (Bagel) | never smaller, also not when shrinking a long name |

  The floor is a fact (C2: 26 to 28 px at 1080p, "a minimum, not a target"); the levels above it are our calculation for a sofa 2.6 m away.
- **Contrast:** 4.5 to 1, large text (from about 55u) 3 to 1, measured at the worst spot behind it (Fact, C3). Text never lies straight on a moving or patterned background: put a plate behind it.
  On player colours always ink: 4.7 to 12. White has only 1.5 to 3.5 (Measured). Nothing important in the outer 5 % on each side.
- **Finding yourself:** on a shared screen an abstract marker took 8 seconds to find, an outline that copies you 3 (Fact, C4, 19 people). Mixing up characters is a top complaint in two big games (Fact, Q1).
  So three marks everywhere: colour, shape, name. Full names for the first 3 seconds after GO; where names would overlap, show the shape (44u).
- **Colour never alone** (Fact, C5). About 1 man in 12 sees colours differently. Player colours only for players, plus two signal colours: good and danger.
  The eight player colours can be told apart with every kind of colour blindness (Measured, `tests/colors.test.ts` keeps it so). Shape and name stay anyway.
- **Not too much to follow:** people keep track of about 3 different things and know exactly who is who for only 1 or 2 (Fact, C6). At most 2 rivals to watch and 3 dangers.
- **Edge of the picture:** nobody reads there while playing (Fact, C7, one designer). Lives and charge belong on the character. The last 5 seconds pulse, get brighter and tick; colour alone is not enough.
- **Vote cards:** 3 games; each one picture, the name, and 2 to 4 words with a verb ("Dodge the wall"). Show whose vote counted. A clear majority wins without a show of chance; only a real tie is drawn, and says so.

### 2.3 Phone
- **Only the controls that work right now** (Fact, H2). Every control has five clear states: play, cooling down, sent, waiting, out.
- **Easiest first:** tap anywhere, straight swipe, two halves of the screen, small buttons. Without looking, people almost always miss the choice of small buttons (Fact, H3, 15 people). No drawn shapes.
- **Sizes:** played without looking 120 px and at most 4 buttons (Fact, H4). Votes and answers 96 px. Anything else 60 px, with 12 px between. Under 15 mm mistakes rise, under 8 mm more than 40 % go wrong (Fact, H5).
- Upright, use two halves; corners only when the phone lies sideways. No swipe starts within 24 px of the side edges or 34 px of the bottom: there the phone itself reacts.
- **Name buttons by what they do**, never A or B. The control on the instructions looks exactly like the one in the game: same colour, shape and word.
- **Text:** "look at the TV" in 5 words, everything else in 15. With the TV talking, 12 of 20 people had trouble reading a second screen (Fact, C8).
- **Answers:** show them in full on the phone, and let people change their mind until time is up. Both are common complaints about quiz games (Fact, C9).
- **Buzz:** 10 to 20 ms for a press. A long, mushy buzz is worse than none (Fact, H6). iPhones do not buzz in the browser, so picture and sound always say the same.
- **Permissions:** 0 while joining. Tilt asks only after a tap, and has an equal way without it.
- **Everyone can play:** holding, mashing, swiping, tilting and shaking each have an alternative (Fact, H7). The stick can go to the other side.
- **Lost connection:** redial by itself, notice a dead line after 4 seconds, reload once per drop at most, and after 10 seconds show one button: "Try again". Never "reload the page" as advice.
  A new phone may take back a seat ("Were you here before?"), but only one that is really disconnected.

### 2.4 Laptop
- **In play:** the picture as large as possible, the controls as one narrow strip. No second score, no second clock.
- **Everywhere else:** each fact and each button once, either in the picture or in the panel. The panel takes at most a quarter of the width and no text under 14 px. Nothing says "on your phone" to somebody without one.
- **Keys** by position on the keyboard, not by letter. Arrow keys always work, and never more than 2 keys at the same time: with 3, some keyboards miss one (Fact, H8).
- In play every key belongs to the game. Menu only with Escape. A click on a reaction must not take the space bar away. No menu appears because the mouse moved.
- Compare how often keyboard and touch players win. In one test touch players died 2.5 times as often (Fact, H9, 12 people). If one side is off by more than 1.3 times, help that side.

### 2.5 Motion
| What | How long |
| --- | --- |
| Answer to a press | at once, over within 100 ms |
| Small change, button, card | 200 ms |
| Something comes in / goes out | 300 / 200 ms |
| Change of scene on the TV | up to 600 ms, input already works |

- About half a second starts to drag (Fact, M1). From the third time in an evening, show the short version.
- **Effects are for success.** Effects when something works made players feel more capable than effects on every swing, which did worse than none (Fact, M2, 1,699 people alone). Three sizes: press, point, decides the round.
- **Late is worse than small.** First make the answer fast, then make it bigger (Weak, M3). Aim: picture under 85 ms, sound under 70. At 300 ms it feels broken (Fact, H10).
- **Reading screens rest.** A demonstration plays twice, then stands still for 2 seconds. Characters settle after 2 seconds. Movement next to text is stressful, for autistic people most (Weak, M4).
- **Flashes:** at most 3 in any second, everything added up: effects, blinking text, blinking characters (Fact, M5). Limits in PACING. Bold stripes: under 20 % of the picture even if they stand still (Fact, M6; stricter than PACING).
- **"Calmer picture"** (one switch, see PACING) swaps movement for a fade of 150 to 250 ms. It does not just cut everything. Nothing important is said by movement alone.

### 2.6 Sound
- Loudness, music under the voice and quiet moments are in PACING, part 4. **One melody means "you won"** and is played for real winners only. When losses sounded like wins, people believed they had won more often (Fact, S1).
- The big fanfare is for the champion of the evening. Effects wear off when they come too often (Weak, M7). A sound heard more than 10 times a game needs 3 or 4 variants.
- A loud surprise gives a sign 0.5 seconds before.
- The host does not talk while people are meant to talk, write or read. Every line can be skipped, and a line needed for playing is also on screen, in 6 words. Full subtitles can be switched on before the start (Fact, S2). The host reads the room code aloud (Jackbox does it, S3).

### 2.7 Waiting
- Waiting is a complaint that keeps coming back in reviews of party games (Weak, Q2). For each game, go through every phase and every role: what does this person do?
- **End a phase as soon as everyone active is done.** No clock keeps running for nobody.
- **After "Ready" or "Sent"** there is still something to touch: reactions, or your character. Say who is missing, by face and name. Remind the slow phone first, then show it on the TV.
- Away after two missed phases: a computer player takes over, and hands back at the first touch.
- **Out of a game:** within 1 second the phone turns into another role, such as a ghost, explained in 6 words. No buttons that do nothing.
- Nothing longer than 3 seconds that cannot be skipped. The winner's moment needs a held button (1 second), so one stray press cannot spoil it for the others.

### 2.8 Coming back for another round
- **Show how close it was:** "2 points behind Zoe". 69 % chose the game they had narrowly won over an easy win (Fact, Q3, winners only).
- **Show the way:** "Game 4 of 8". Then nobody has to ask how long it takes, and leaving after a game feels like a good end.
- **Low places without shame:** each player gets one true good thing. No sad faces, no red, no "last place" on result screens. Being funny when you lose *inside* a game is fine.
- **Ties are ties:** the same place, and "X and Y win". In the finale everyone is on stage with a name.
- **The end:** "Another party" and "That's it for tonight", same size, equally friendly. Same people, same seats, at most 2 presses to the next vote. A clear, chosen end leaves a better feeling (Fact, Q4).
- **Choice:** 3 to 5 options are enough (Weak, Q5).

### 2.9 Never do
Common in online games, and they do work for a while. We want people to come back because it was fun (our choice; what they are: Q6).
- Daily rewards, streaks, content that runs out, anything locked behind time or invitations.
- Asking for notifications. Starting a new party by itself. "Are you sure you want to let your friends down?"
- Messages in a player's name, or an invented "Zoe is waiting for you".
- Faked near misses, secret help, secretly changed points or odds. Help for those behind is fine if everyone can see it.
- Laughing at a player for being last, slow, away or colour-blind.

### 2.10 Already right: please keep
Big code next to QR code and address. Three marks per player, ink on player colours. Votes can be changed, and voting ends when all are in. The phone never gives the result away.
One big control, nothing blinking on it. The gap to the next player on the phone. One award at a time. Same seats next time. "Leave the party?" with a clear way to stay. The key strip on laptops.

## 3. Checklist for a new screen or minigame
1. Which one screen do people look at? Does anybody have to read the other one while something can hit them?
2. Can you say the goal in 8 words and the control in one verb? Is that all the instructions show?
3. Is everything needed to play or decide 50u or more, and readable 1 metre from a 13-inch laptop?
4. Does every player find themselves in 2 seconds, with 8 people, and in a black-and-white screenshot?
5. How many things move? More than one while people read, or more than two areas otherwise: take something out.
6. Does every press show and sound within 100 ms, also on an iPhone, which cannot buzz?
7. Can it be played without looking at the phone, with one thumb? On a laptop with arrows and at most two keys?
8. What does each person do in each phase: finished first, knocked out, joined late? Ever more than 10 seconds of nothing?
9. What happens if a phone goes to sleep in the middle and comes back?
10. Does it work with "Calmer picture", without sound, and with fewer than 4 flashes in any second?
11. Can everything longer than 3 seconds be skipped, but not by accident?
12. How does the person in last place feel on the final picture? Would they press "Another party"?

## 4. Sources
Collected on 31 Dec 2026. Most are about ordinary apps, solo games or laboratories; **none** measured an evening with 4 to 8 friends and one TV. Numbers in brackets are people tested.

**Joining.** J1 [NN/g](https://www.nngroup.com/articles/qr-code-guidelines/). J2 [survey, USA 2021](https://yougov.com/en-us/articles/36657-qr-codes-leaving-older-americans-behind): 14 %, from age 65 20 %. J3 [copying codes, 2016](https://discovery.ucl.ac.uk/id/eprint/1505727/1/1-s2.0-S1071581916300854-main%281%29.pdf) (19). J4 weak: [browser games and size](https://www.w3.org/2018/12/games-workshop/papers/size-matters.html), only a connection, not a cause. J5 weak: [one confused player](https://steamcommunity.com/app/1211630/discussions/0/3117024613297321629). Also: [join at any time](https://docs.crazygames.com/requirements/multiplayer/), one portal's rule. Weak: [iPhones hanging after sleep](https://bugs.webkit.org/show_bug.cgi?id=308073), an unconfirmed report.

**Looking and reading.** C1 [moving attention between screens](https://tdjneate.github.io/papers/mediatingAttention.pdf) (18). C2 [Xbox 101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101), [Fire TV](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html), [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/?p=3285); sofa distance: [BBC](https://informitv.com/?p=13799). C3 [Xbox 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102). C4 [finding yourself on public screens](https://www.medien.ifi.lmu.de/pubdb/publications/pub/khamis2018chi1/khamis2018chi1.pdf) (19). C5 [Xbox 103](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103), [MedlinePlus](https://medlineplus.gov/genetics/condition/color-vision-deficiency/). C6 [tracking things with an identity](https://www.frontiersin.org/articles/10.3389/fpsyg.2012.00307/full), one experiment. C7 weak: [a designer on the edge of vision](https://gamedeveloper.com/design/perceiving-without-looking-designing-huds-for-peripheral-vision). C8 [second screens and text](https://openaccess.city.ac.uk/id/eprint/18535/) (20). C9 [review of 93 Kahoot studies](https://research.gold.ac.uk/id/eprint/39435/1/1-s2.0-S0360131520300208-main.pdf). In-play text: 73 to 87 % of subtitles [were not read](https://pmc.ncbi.nlm.nih.gov/articles/PMC12452717/) (64). Two screens at once: makers of [ZombiU](https://iwataasks.nintendo.com/interviews/wiiu/zombiu/0/2) and [Sunderfolk](https://dreamhaven.com/sunderfolk/sunder-dev-diary-2---designing-a-collaborative-world), weak. Help helped only in the [most complex of three games](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf) (45,000).

**Hands.** H1 [cost of switching displays](https://typeset.io/pdf/the-cost-of-display-switching-a-comparison-of-mobile-large-4ck87kcn2j.pdf) (26). H2 [AirConsole](https://developers.airconsole.com/smartphones-as-controllers), a maker's advice. H3 [gestures and buttons without looking](https://research.google.com/pubs/archive/37157.pdf) (15). H4 [phone as a blind controller](https://hci.rwth-aachen.de/publications/corsten2015a.pdf), sideways, two hands. H5 [100 million taps](https://typeset.io/pdf/100-000-000-taps-analysis-and-improvement-of-touch-4jul17t16a.pdf). H6 [Android](https://developer.android.com/develop/ui/views/haptics/haptics-principles); [who can buzz](https://caniuse.com/mdn-api_navigator_vibrate). H7 [Xbox 107](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107). H8 [keyboards that miss keys](https://www.microsoft.com/appliedsciences/content/projects/AntiGhostingExplained.aspx). H9 [touch against real buttons](https://www.csit.carleton.ca/~rteather/pdfs/fp2010.pdf) (12). H10 [delay of touch buttons](https://theses.gla.ac.uk/7075/1/2016kaaresojaphd.pdf).

**Motion and sound.** M1 [NN/g](https://nngroup.com/articles/animation-duration). M2 [effects on success, 2024](https://publikationen.bibliothek.kit.edu/1000171104/152952099) (1,699). M3 weak: [timing against strength](https://arxiv.org/pdf/2610.08681), small, about charts. M4 weak: [movement beside text](https://arxiv.org/pdf/2211.11993v1), few people, no test of chance; web rule: [must be pausable after 5 s](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html). M5 [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html). M6 [Xbox 118](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118). M7 weak: [interviews](https://eprints.staffs.ac.uk/8527/1/3677084.pdf) (12). Two moving areas: weak, [one study](https://orbi.umons.ac.be/bitstream/20.500.12907/41695/1/tvx2014_mm.pdf) (10). Fades: [Apple](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria). S1 [sounds of slot machines](https://uwaterloo.ca/news/news/music-gamblers-ears). S2 [Xbox 104](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/104). S3 [Jackbox](https://www.jackboxgames.com/new-accessibility-features-in-the-jackbox-party-pack-7/). The Xbox pages are now an archive; newer versions live on docs.xbox.com.

**Staying.** Q1 player reviews of [Pummel Party](https://steamcommunity.com/app/880940/negativereviews/?browsefilter=toprated) and [Among Us](https://steamcommunity.com/app/945360/negativereviews/?browsefilter=toprated): real complaints, not a sample. Q2 weak: [reviews with few votes](https://steamcommunity.com/app/1850960/negativereviews/?browsefilter=toprated). Q3 [close wins](https://bps.org.uk/research-digest/why-risk-losing-more-fun-easy-win). Q4 [how people leave games](https://arxiv.org/html/2406.00189v1). Q5 weak: [many studies on choice](https://selfdeterminationtheory.org/wp-content/uploads/2019/10/2008_PatallCooperRobinson_PsychBulletin.pdf), small differences. Q6 dark patterns in games: [2013](https://gup.ub.gu.se/file/101018), [overview](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf). That a low place hurts [has not been shown](https://gwern.net/doc/psychology/2018-velez.pdf), but the study was small; our rule is about manners.

**Left out because nobody could check it:** how many people leave a party because of a screen, how long a scan takes in a living room, whether reactions keep people from picking up another app.
