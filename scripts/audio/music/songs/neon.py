"""Neon: night-drive synthwave in F sharp minor. Pumping bass, glass arpeggios, gated snare, a wide saw lead."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('neon', 108, 24)
    s.chords(0, 'F#m | F#m | D | E | F#m | F#m | Bm7 | C#m7')
    s.chords(8, 'Dmaj9 | E | C#m7 | F#m7 | Dmaj9 | E | F#m | F#m/E')
    s.chords(16, 'Bm9 | E9sus4 | Amaj9 | F#m9 | Bm9 | G#m7b5 C#7 | F#m9 | C#7sus4 C#7')

    ld = s.part('lead', **rack('syn_lead', level=-18, delay=(3, 0.42, -11), line=dict(osc='saw', glide=0.07, attack=0.012, release=0.12, vibrato=(5.2, 18, 0.25), filter=(700, 5200, 1.0))))
    ld.play(8, """F#5.6 E5.2 C#5.4 A4.4 | B4.6 E5.2 G#5.8v | G#5.4 F#5.2 E5.2 C#5.4 E5.4 | F#5.4 E5.2 C#5.2 A4.8v |
      F#5.6 A5.2 C#6.4 A5.4 | B5.6 A5.2 G#5.4 E5.4 | F#5.2' C#6.2' B5.4 F#6.8v | r.4 E6.2 C#6.2 A5.4 B5.2 C#6.2""", vel=0.85)
    ld.play(16, """D6.6 C#6.2 A5.4 F#5.4 | B5.6 A5.2 F#5.4 E5.4 | C#6.6 B5.2 G#5.4 E5.4 | A5.4 G#5.2 F#5.2 C#5.8v |
      D5.4 F#5.4 A5.4 C#6.4 | D6.4 B5.4 F6.4 C#6.4 | C#6.8v A5.4 F#5.4 | F#5.4 G#5.4 F5.8v""", vel=0.88)
    bl = s.part('bell', **rack('syn_bell', level=-21.5, pan=-0.25, delay=(3, 0.45, -11)))
    bl.play(0, "r.4 C#6.2 A5.2 F#5.4 r.4 | r.4 C#6.2 A5.2 E6.4 C#6.4 | r.4 A5.2 F#5.2 D5.4 r.4 | r.4 B5.2 G#5.2 E6.4 B5.4 | r.4 C#6.2 A5.2 F#5.4 r.4 | r.4 C#6.2 A5.2 E6.4 F#6.4 | r.4 D6.2 B5.2 F#5.4 A5.4 | r.4 E6.2 C#6.2 G#5.4 B5.4", vel=0.8)
    ar = s.part('arp', **rack('syn_arp', level=-22, pan=0.25, opts=dict(duty=0.4, cut=450, env=3600, fd=0.10, r=0.14, q=2.2), delay=(3, 0.35, -15), duck=(4, 3)))
    ar.arp(0, 24, [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1], step=1, n=3, lo=57, hi=74, vel=0.65, accents=[1, .6, .75, .6, .9, .6, .75, .6], rootless=False)
    ar.dyn(0, 8, 0.7, 1.15)
    pad = s.part('pad', **rack('syn_pad', level=-22.5, duck=(7, 3.6)))
    pad.pad(0, 24, n=4, lo=54, hi=74, vel=0.8, rootless=False)
    st = s.part('stabs', **rack('syn_stab', level=-24.5, pan=-0.35, delay=(3, 0.4, -14)))
    st.comp(8, 15, "..x..x....x.....", n=3, lo=60, hi=77, vel=0.7, rootless=False)

    bass = s.part('bass', **rack('syn_bass', level=-18, lo=29, opts=dict(cut=420, env=1500, d=0.15, q=1.9, r=0.04), duck=(5, 2.6)))
    run = "1.2 1.1 1.1 1.2 1.1 1.1 1.2 1.1 1.1 8.2 1.1 1.1 |"
    turn = "1.2 1.1 1.1 1.2 1.1 1.1 1.2 1.1 1.1 5.2 7.2 |"
    half = "1.2 1.1 1.1 1.2 1.1 1.1 1.2 1.1 1.1 8.2 <.2 |"
    bass.play(0, (run + turn) * 4, vel=0.85)
    bass.play(8, (run + turn) * 4, vel=0.9)
    bass.play(16, (run + turn) * 2 + run + half + run + "1.2 1.1 1.1 1.2 1.1 1.1 1.2 1.2 3.2 5.2", vel=0.92)

    d = s.drums('kit', voices={'k': ('kick', {'f0': 50, 'dec': 0.26, 'click': 0.25}), 's': 'gated', 'h': ('hat', {'dec': 0.028}), 'o': 'ohat', 'cr': 'crash', 'cr2': 'crash', 'clap': 'clap',
                't1': ('tom', {'f0': 175}), 't2': ('tom', {'f0': 145}), 't3': ('tom', {'f0': 118}), 't5': ('tom', {'f0': 88}), 'whi': ('rise', {'sec': 3.8, 'lo': 300, 'hi': 5000})},
                levels=dict(k=-18.5, s=-18.5, h=-30, cy=-28.5, t=-20.5, pc=-28), human=(0.5, 0.05), rev=dict(s=-13, t=-12, k=None))
    d.grid(0, 8, k="X...X...X...X...", s="............X...", h="..x...x...x...x.")
    d.grid(4, 4, s="....X.......X...")
    d.grid(8, 16, k="X...X...X...X...", s="....X.......X...", h="x.xox.xox.xox.xo", o="..............x.")
    d.grid(16, 8, clap="....x.......x...")
    for b in (0, 8, 16):
        d.grid(b, 1, cr="X...............")
    d.grid(8, 1, whi="X...............")
    d.fill(7, dict(k="X...X...X...X...", s="....X...", t1="........xx......", t2="..........xx....", t3="............x...", t5="..............X."))
    d.fill(15, dict(k="X...X...X...X...", s="....X.....X.XXXX", h="x.xox.xo........"))
    d.fill(23, dict(k="X...X...X...X...", s="....X...", clap="....x...", t1="........x..x....", t3="............x...", t5="..............XX"))
    s.master = dict(space='hall', wet=-4, thresh=-16, drive=0, match=0.5)
    return s
