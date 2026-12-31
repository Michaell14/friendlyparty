"""Chiptune B: a bouncing hop in F with thin pulses, a walking triangle and lots of air."""
from engine.score import Song

CLEAN = [('hp', 130), ('lp', 12000)]


def compose():
    s = Song('chiptune_b', 136, 28, swing8=0.60)
    s.kbps = 88
    s.chords(0, 'F | D7 | Gm7 | C7 | F | D7 | Gm7 C7 | F C7')
    s.chords(8, 'F | D7 | Gm7 | C7 | F | D7 | Gm7 C7 | F F7')
    s.chords(16, 'Bb | Bdim7 | F/C | D7 | G7 | G7 | C7 | C7')
    s.chords(24, 'F | D7 | Gm7 C7 | Fsus2:2 F:2')

    a = """F5.2' A5.2' C6.2' A5.2' r.2 C6.1 D6.1 C6.2' A5.2' | F#5.2' A5.2' C6.2' A5.2' r.2 D6.2' C6.2' A5.2' |
      Bb5.2' A5.1 Bb5.1 D6.2' Bb5.2' G5.2' r.2 D5.2' F5.2' | E5.2' D5.1 E5.1 G5.2' Bb5.2' G5.2 A5.1 G5.1 E5.2' r.2 |
      F5.2' A5.2' C6.2' A5.2' r.2 C6.1 D6.1 C6.2' A5.2' | F#5.2' A5.2' C6.2' A5.2' r.2 D6.2' C6.2' A5.2' | Bb5.2' D6.2' G5.2' Bb5.2' E5.2' G5.2' C6.2' Bb5.2' |"""
    b = """D6.4 Bb5.2 D6.2 F6.4 D6.4 | D6.4 B5.2 D6.2 F6.4 D6.4 | C6.4 A5.2 C6.2 F6.4 C6.4 | F#5.4 A5.2 C6.2 D6.4 r.4 |
      B5.2' B5.2' r.2 G5.2' B5.2 C6.2 D6.2 B5.2 | F6.4 D6.2 B5.2 G5.4 r.4 | C6.2' C6.2' r.2 G5.2' Bb5.2 C6.2 D6.2 E6.2 | G6.2 E6.2 C6.2 Bb5.2 G5.2 E5.2 C5.2' r.2 |"""
    end = """F5.2' A5.2' C6.2' A5.2' r.2 C6.1 D6.1 C6.2' A5.2' | F#5.2' A5.2' C6.2' A5.2' r.2 D6.2' C6.2' A5.2' | Bb5.2' D6.2' G5.2' Bb5.2' E5.2' G5.2' C6.2' E6.2' | F5.2' C6.2' Bb5.4 F6.6 r.2"""
    p1 = s.part('pulse1', voice='chip', opts=dict(duty=[0.5, 0.25, 0.25], d=0.16, s=0.45, vibrato=14), level=-18.5, rev=-19, pan=-0.15, human=(0, 0.03), gate=0.85, delay=(4, 0.3, -17), fx=CLEAN)
    p1.play(0, a + "A5.2' F5.2' r.2 F5.2' E5.2 G5.2 C5.2' r.2 | " + a + "A5.2' F5.2' r.2 F5.2' Eb5.2 F5.2 A5.2' C6.2' | " + b + end, vel=0.85)
    p2 = s.part('pulse2', voice='chip', opts=dict(duty=0.125, d=0.14, s=0.4, vibrato=8), level=-22.5, rev=-18, pan=0.3, human=(0, 0.03), gate=0.8, fx=CLEAN)
    p2.play(0, "r.8 A4.2' r.6 | r.8 F#4.2' r.6 | r.10 G4.2' r.4 | r.12 Bb4.2' G4.2' | r.8 A4.2' r.6 | r.8 F#4.2' r.6 | r.16 | r.4 [A4].2' r.10", vel=0.75)
    p2.harmonise(p1, (8, 28), min_gap=3, max_gap=8, vel=0.9)
    off = s.part('chords', voice='chip', opts=dict(duty=0.25, d=0.07, s=0.0, vibrato=0, r=0.02), level=-25, rev=-18, pan=0.1, width=1, human=(0, 0.04), gate=0.5, fx=CLEAN)
    off.comp(0, 27, "..x...x...x...x.", n=3, lo=62, hi=77, vel=0.7, rootless=False)
    blip = s.part('sparkle', voice='chip', opts=dict(duty=0.5, d=0.05, s=0.0, vibrato=0, r=0.02), level=-28, rev=-14, pan=-0.45, human=(0, 0.04), gate=0.6, delay=(3, 0.5, -12), fx=CLEAN)
    blip.play(3, "r.12 {C7.1 E7.1 G7.1 C8.1} | r.48 | r.12 {C7.1 E7.1 G7.1 C8.1}", vel=0.6)
    blip.play(19, "r.12 {D7.1 F#7.1 A7.1 D8.1} | r.16 | r.12 {G7.1 F7.1 D7.1 B6.1} | r.16 | r.12 {C7.1 E7.1 G7.1 C8.1}", vel=0.6)

    tri = s.part('bass', voice='chiptri', opts={}, lo=36, level=-17.5, rev=None, mono=True, human=(0, 0.02), gate=0.6, fx=[('hp', 40), ('pk', 700, 3, 0.7), ('lp', 9000)])
    hop = "1.4 5.4 8.2' 5.2' 3.2' <.2' |"
    sp = "1.4 5.2' <.2' 1.4 5.2' <.2' |"
    tri.play(0, hop * 6 + sp + "1.4 5.4 1.2' 3.2' 5.2' <.2' |" + hop * 6 + sp + "1.4 5.4 1.2' 3.2' 5.2' <.2' |", vel=0.9)
    tri.play(16, hop * 7 + "1.2' 1.2' r.2 1.2' 5.2' 7.2' 8.2' <.2' |" + hop * 2 + sp + "1.2' 5.2' 4.4 1.4 r.4", vel=0.9)

    d = s.drums('noise', voices={'k': 'chipkick', 's': [('chipnoise', {'dec': 0.08, 'rate': 16000}), ('chiptom', {'f0': 230, 'gain': 0.4})], 'h': ('chipnoise', {'dec': 0.02, 'rate': 44100}), 'o': ('chipnoise', {'dec': 0.08, 'rate': 44100}),
                'cr': ('chipnoise', {'dec': 0.4, 'rate': 30000}), 't1': ('chiptom', {'f0': 280}), 't3': ('chiptom', {'f0': 210}), 't5': ('chiptom', {'f0': 150})},
                levels=dict(k=-19.5, s=-22, h=-30, cy=-30, t=-22.5), human=(0, 0.04), rev=dict(k=None, s=-22, h=None, cy=-20, t=-22), eq=dict(h=[('hp', 3000), ('lp', 12000)], s=[('lp', 10500)], cy=[('hp', 900), ('lp', 10000)]))
    d.grid(0, 28, k="X.......X.....x.", s="....x..g....x..g", h="x...x.x.x...x.x.", o="..o.......o.....")
    d.grid(16, 8, k="X.....x.X.....x.", s="....x..g....x.gg", h="x.x.x.x.x.x.x.x.")
    for b in (0, 8, 16, 24):
        d.grid(b, 1, cr="x...............")
    d.fill(7, dict(k="X.......X.......", s="....x...", t1="........x.x.....", t3="............x...", t5="..............x."))
    d.fill(15, dict(k="X.......X...X...", s="....x...x.x.xxXX"))
    d.fill(23, dict(k="X.X...X.X.......", s="....X...", t1="........xx......", t3="..........xx....", t5="............X..."))
    d.fill(27, dict(k="X.X.X...X.......", s="X.X.X...X...x.xx"))
    s.master = dict(space='room', wet=0, match=0.45, tilt=[0, -1, -1, -0.5, 0.5, 1, 1, 0.5, 0, 0])
    return s
