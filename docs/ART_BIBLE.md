# Art bible

## The idea
Friendly Party is a night on a slightly unhinged television network. The shared screen is **the TV**, every phone is
**a remote**, and each minigame is **a channel**, which is why one is clay, the next is a Game Boy and the one after is a
stained-glass window. The cast are the stars of the network's shows. **Cathy Ray**, a presenter with a TV for a head, hosts.

Tone: quick, dry, affectionate. Saturday-night variety show, not kindergarten. Jokes are short. Cathy teases, and mostly
herself (AUDIO.md has her rules). Nobody is ever insulted for losing; the *show* is the butt of the joke. Tagline: **"It was friendly when we started."**

## The network look (everything outside a minigame)
Think late-60s/70s broadcast graphics (test cards, idents, chunky channel numbers), rebuilt as bold modern vector shapes.
- **Ink** `#17122b`: all outlines, text on colour, dark panels. Never pure black.
- **Phosphor** `#f6f7ff`: light panels, text on ink. Never pure white for big areas, never cream or beige.
- **The bars** (the brand): yellow `#ffd60a`, cyan `#12d6df`, green `#35d07f`, magenta `#f53d9b`, red `#ff4438`, blue `#3d5bff`, in that order.
  The six-bar strip is the signature: in the logo, in wipes between screens, in progress bars. Use it once per screen, not everywhere.
- Each screen is **one flat saturated field** plus ink and phosphor, with one big geometric test-card motif (concentric rings, grid, wedge fans, quarter circles)
  drawn slightly darker or lighter than the field. No gradients-as-decoration, no glassmorphism, no glow blobs, no purple-to-blue anything.
- **Shapes**: thick ink outline (4–6 px at 1080p), hard offset shadow (ink, 6–10 px down, 0 blur), CRT-rounded rectangles (big radius, sides very slightly bulging where it is cheap to do).
- **Type**: *Bagel Fat One* for titles, numbers and buttons (sentence case or Title Case; ALL CAPS only for short stings like "FINISH!"). *Gabarito* 500–800 for everything else.
  On the TV, in px at 1080p: nothing under 30 in Gabarito or 28 in Bagel Fat One, and 50 or more for what people need to play. On phones nothing under 15 px. All sizes: [UX.md](UX.md).
- **Channel numbers** are a graphic element: huge, tight, cropped by the edge.
- **Motion**: snappy and physical. In: 220–420 ms with overshoot (outBack). Out: 140–200 ms. Things arrive in sequence (40–70 ms stagger). One hero movement per screen; the rest stays calm.
  Transitions between phases are a channel flip: 1–2 frames of static, the bars wipe through, new screen lands. Respect `prefers-reduced-motion`.
- Animate `transform` and `opacity` only. No `filter`/`backdrop-filter`/`box-shadow` animation, no blur.

## Players
Eight slots, each a colour **and** a shape (circle, triangle, square, star, diamond, cross, heart, hex) from `PLAYER_COLORS`.
Colour is never the only signal: always show the glyph, name or character too. Characters wear one item in the player colour (tie, cape, headband …).

## The cast
`src/characters/roster.ts` is the source of truth. Same proportions everywhere: chunky vinyl-toy bodies, head+torso ≈ 75% of height, stubby legs, mitten hands, big readable faces.
Each must be recognisable as a **solid silhouette at 40 px**. Distinct silhouettes come before detail.
2D look: flat colour + one shadow shape + one highlight, ink outline of constant weight. 3D look: toon-shaded vinyl, two-tone ramp, soft rim light, ink outline.

## Channels (minigames)
Inside a game the network look steps back and the game's own art style takes over **completely**: palette, texture, type, particles, camera.
A screenshot of any game should be recognisable as that game and no other. Rules that still hold everywhere:
1. **Readable from the sofa.** Characters 130 px tall or more in 2D, never under 110, unless the game is about crowds or mazes; the play space fills the screen; one glance tells you who is where.
2. **Composed.** Foreground / play layer / background separated by value and saturation: the play layer has the strongest contrast. Backgrounds are designed scenes, not empty gradients.
3. **Alive.** Idle motion in the set, reactions in the crowd, anticipation before danger, squash on landing, particles on contact, shake on big hits, a proper finish.
4. **Fair.** Danger is telegraphed (shape + colour + sound) before it hurts.
5. The house HUD (timer, plates) sits in the top 90 px. Keep that strip free of gameplay.
Avoid: default-material grey 3D boxes, unlit floating primitives, neon-on-black unless the game *is* the neon one, text-only screens, emoji as art, rainbow confetti for everything, tiny characters in a big void.

## Sound
Real-instrument soundtrack (see `docs/AUDIO.md`), tactile effects, crowd reactions, Cathy's announcer voice. Every input makes a sound somewhere within 100 ms.
