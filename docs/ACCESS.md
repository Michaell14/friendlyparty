# Who can play

One screen for everybody and a phone in every hand: that leaves room for people who see, hear or move differently, and shuts some out. This page says
what works, what does not, and which games are hard for whom. Measured on the real pages with scripts and simulated colour vision, **not yet tried with
people who need it, and not with a real screen reader.** That is the most useful thing anybody could do next.

## What there is
| Setting | Where | What it does |
| --- | --- | --- |
| **Easy controls** | Phone: *Comfort* in the lobby, or the menu at any time | Press once instead of holding or hammering. Keys and a stick instead of swiping, tilting, shaking and pulling |
| **Stick on the other side** | The same place | For left hands |
| **Calmer picture** | Host's phone: *Comfort*. Any other phone can switch it on there, too | No shaking, no flashing, no wipes between screens, for everybody |
| **More time** | Host's phone: *Comfort* | For voting, reading and writing |
| **Games** | Host's phone: *Tonight's schedule* in the lobby | Leaves out a whole kind, such as quizzes or writing |
| **Pause** | Menu on the host's phone | Everything stops, clocks too |

A phone or computer that asks for less motion gets the calm version by itself. If it is the host's phone, it offers the same for the TV. The phone page follows the
text size set in the browser only up to about a quarter larger; beyond that it can be zoomed with two fingers wherever something is read. Every game also works on a laptop with keys.

## What holds everywhere
- **Colour never alone.** Every player is a colour, a shape and a name; no face stands anywhere with only its colour. Answers have letters, lanes have arrows.
- **Contrast.** Text on shared screens and controllers has at least 4.5 to 1, large text and keys 3 to 1, on all eight player colours, measured against the
  pixels behind it. The exceptions are answers that can no longer be chosen (about 3 to 1) and game titles, which have a dark outline instead.
- **Flashes.** No large area flashes more than three times a second, calm or not; the engine swallows a flash that follows too soon. Recorded and checked frame by frame: every surprise, the
  break, the finale and the 20 games with the most going on, not all of them. Small lights, such as lamps on a beat, can be faster.
- **Keys** on a phone are at least 44 px. Sorting, cutting and peeking at a secret work with taps, for everybody.
- **Sound is an extra.** What the announcer says stands in a bubble or is there to be seen anyway. iPhones do not buzz in the browser, so nothing may depend on that:
  a phone that thumps says why in words, too.
- **Screen readers on the phone.** Each screen has a headline, names the tab and is read out when it comes. Votes, answers, text fields, sliders and sorting have names, and
  what has just happened is announced, as are the last ten seconds.

## What does not work
- **Without sight nobody can play alone.** The TV is a picture, and only its announcer speaks. With a neighbour who describes it, the games where question and answers are on the
  phone are possible: quizzes, *Undercover*, *Yearbook*, *Fake News*, *Punch Line*.
- **Everything is in English.** There is no translation, and the quizzes know a lot about the English-speaking world.
- **The camera still moves** in the calm picture. Whoever gets sick from that should sit further away and skip *Raft Riot*, *Cardboard Grand Prix* and *Pin Pals*.
- **No slower game.** More time does not slow down running, jumping and rhythm.
- **Only the host can pause, and only the host can undo the calmer picture.** Everybody else has to say so out loud.

## Hard games
From pictures, rules and code, not from people who tried. 46 of the first 94 games were looked at in simulated colour vision, chosen because colour means something in them.
Two needed a second sign and have it now: white bands on the gnomes in *Mow Problems*, a white tick on tested panes in *Pane Management*.

| For | Games | Why, and what helps |
| --- | --- | --- |
| Seeing badly | Lost in Transmission, Sheep Census, Bullet Ballet, Tin Tanks, Ghost Shift | Small things on a full picture. Sit close, or open the picture on your own phone or laptop |
| Hearing nothing | Get Your Story Straight, Signal Boost | Played by talking. In Signal Boost the screen shows the orders too, a little later, and only a bonus is lost. In the other one nothing replaces listening: skip it, or agree with pointing and fingers |
| One hand, or little strength | Couch Clash, Beach Blobs, Snowmageddon, Staged Fight, Bullet Ballet, Pivot! | Stick and key at the same time. Easy controls end the holding; put the phone on the table |
| Slow or shaky hands | High Noon, Glass Act, Flip Side, Rope Burn, Wall to Wall, Dance Floor Emergency | A moment too late is too late. Nothing helps but company: most are over within a minute |
| Little English | Spelling Bees, Word Bomb, Fake News, Punch Line, all quizzes | Switch off *Brain* and *Creative* under Games; what is left needs almost no reading |

## For those who build
The rules are in [UX.md](UX.md), the colours are checked by `tests/colors.test.ts`. `tests/access.test.ts` guards part of this page: shapes with every face,
headlines, zoom, a tap for every gesture, *Comfort* in every lobby. Contrast, flashes and key sizes were measured once and no test repeats it. A new game should be looked at once in simulated colour vision (Chrome:
developer tools, *Rendering*) and once without sound. Its held or hammered keys need `press` (see [GAME_GUIDE.md](GAME_GUIDE.md)), or easy controls do not know them.
