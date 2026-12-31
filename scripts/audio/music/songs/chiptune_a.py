"""Chiptune A: heroic square waves in C minor with the big borrowed cadence (flat six, flat seven, major one)."""
from engine.score import Song

CLEAN = [('hp', 120), ('lp', 12500)]


def compose():
    s = Song('chiptune_a', 150, 32)
    s.chords(0, 'Cm | Ab | Bb | Eb G7/D | Cm | Fm | Ab Bb | G7')
    s.chords(8, 'Cm | Ab | Bb | Eb G7/D | Cm | Fm | Ab Bb | Cm')
    s.chords(16, 'Ab | Bb | Gm7 | Cm | Ab | Bb | C:1 Fadd9/C:1 C:2 | C')
    s.chords(24, 'Fm7 | Bb7 | Ebmaj7 | Abmaj7 | Dm7b5 | G7 | Cm | G7')

    a = """C5.3 G4.1 C5.2 Eb5.2 G5.6 F5.1 Eb5.1 | F5.3 Eb5.1 C5.2 Ab4.2 C5.6 Eb5.2 | D5.3 C5.1 D5.2 F5.2 Bb5.6 Ab5.1 G5.1 | G5.4 Bb5.2 G5.2 F5.4 D5.2 B4.2 |
      C5.3 G4.1 C5.2 Eb5.2 G5.6 C6.2 | Ab5.3 G5.1 F5.2 Ab5.2 C6.6 Ab5.2 | C6.3 Bb5.1 Ab5.2 C6.2 D6.3 C6.1 Bb5.2 D6.2 |"""
    b = """C6.6 Bb5.1 Ab5.1 Eb5.4 Ab5.4 | D6.6 C6.1 Bb5.1 F5.4 Bb5.4 | Bb5.6 A5.1 G5.1 D5.4 G5.4 | C6.4 D6.2 Eb6.2 G5.8 |
      C6.6 Bb5.1 Ab5.1 Eb6.4 C6.4 | D6.6 C6.1 Bb5.1 F6.4 D6.4 | C5.2' G5.2' F5.4 C6.8 | E6.4 D6.2 C6.2 G5.4 r.4"""
    c = """Ab5.1 C6.1 F5.1 Ab5.1 C5.1 F5.1 Ab4.1 C5.1 F5.2 Ab5.2 C6.4 | Ab5.1 D6.1 F5.1 Ab5.1 D5.1 F5.1 Bb4.1 D5.1 F5.2 Ab5.2 D6.4 |
      G5.1 Bb5.1 Eb5.1 G5.1 Bb4.1 Eb5.1 G4.1 Bb4.1 Eb5.2 G5.2 Bb5.4 | C6.4 G5.2 Ab5.2 C6.2 Eb6.6 |
      F6.3 D6.1 C6.2 Ab5.2 F5.4 Ab5.4 | G5.2 B5.2 D6.2 F6.2 D6.2 B5.2 G5.2 F5.2 | Eb5.2 G5.2 C6.2 D6.2 Eb6.4 C6.4 | D6.2 B5.2 G5.2 B5.2 D6.1 D6.1 D6.1 D6.1 G6.4!"""
    tune = a + "D6.2' B5.2' G5.2' D5.2' G5.2 B5.2 D6.4! | " + a + "Eb6.2 D6.2 C6.8 r.4 | " + b + ' | ' + c
    p1 = s.part('pulse1', voice='chip', opts=dict(duty=[0.125, 0.25], d=0.35, s=0.6, vibrato=16), level=-18, rev=-20, pan=-0.12, human=(0, 0.03), gate=0.9, delay=(3, 0.38, -13), fx=CLEAN)
    p1.play(0, tune, vel=0.85)
    p2 = s.part('pulse2', voice='chip', opts=dict(duty=0.5, d=0.3, s=0.5, vibrato=10), level=-22.5, rev=-20, pan=0.3, human=(0, 0.03), gate=0.88, fx=CLEAN)
    p2.harmonise(p1, (8, 15), min_gap=3, max_gap=8)
    p2.harmonise(p1, (16, 24), min_gap=3, max_gap=8)
    p2.play(0, "r.12 C5.1 Eb5.1 G5.2' | r.12 Ab4.1 C5.1 Eb5.2' | r.12 Bb4.1 D5.1 F5.2' | r.16 | r.12 C5.1 Eb5.1 G5.2' | r.12 F5.1 Ab5.1 C6.2' | r.16 | [B4].2' [G4].2' [D4].2' [B3].2' D5.2 G5.2 B5.4", vel=0.7)
    p2.play(27, "r.8 Eb5.2 G5.6 | D6.3 Ab5.1 F5.2 D5.2 C5.4 D5.4 | B4.2 D5.2 F5.2 G5.2 F5.2 D5.2 B4.2 D5.2 | r.16 | B5.2 G5.2 D5.2 G5.2 B5.1 B5.1 B5.1 B5.1 B5.4", vel=0.75)
    ar = s.part('arp', voice='chip', opts=dict(duty=0.125, d=0.09, s=0.2, vibrato=0, r=0.02), level=-25, rev=-18, pan=0.45, human=(0, 0.04), gate=0.8, delay=(2, 0.35, -16), fx=CLEAN)
    ar.arp(0, 24, [0, 1, 2, 3, 2, 1, 2, 3], step=1, n=3, lo=67, hi=84, vel=0.7, accents=[1, .7, .8, .7])
    ar.arp(24, 8, [3, 2, 1, 0], step=2, n=3, lo=67, hi=84, vel=0.7)
    pw = s.part('saw_pad', voice='super', opts=dict(voices=4, detune=9, a=0.02, d=0.5, s=0.7, r=0.12, cut=1800, env=600), level=-26.5, rev=-14, human=(0, 0.02), fx=[('hp', 220)])
    pw.pad(16, 16, n=3, lo=55, hi=72, vel=0.7, rootless=False)

    tri = s.part('bass', voice='chiptri', opts={}, lo=36, level=-17.5, rev=None, mono=True, human=(0, 0.02), gate=0.85, fx=[('hp', 40), ('pk', 700, 3, 0.7), ('lp', 9000)])
    gal = "1.2 1.1' 1.1' 8.2' 1.2 1.2 1.1' 1.1' 8.2' 5.2 |"
    spl = "1.2 1.1' 1.1' 8.2' 5.2 1.2 1.1' 1.1' 8.2' 5.2 |"
    tri.play(0, gal * 3 + spl + gal * 2 + spl + "1.2' 1.2' 1.2' 1.2' 1.2 3.2 5.4", vel=0.9)
    tri.play(8, gal * 3 + spl + gal * 2 + spl + "1.2 1.1' 1.1' 8.2' 5.2 1.4 r.4", vel=0.9)
    tri.play(16, gal * 6 + "C2.2' G2.2' F2.4 1.4 1.2 5.2 | 1.2 1.1' 1.1' 8.2' 1.2 3.2 5.2 8.4", vel=0.95)
    tri.play(24, "1.4 5.2 8.2 1.4 5.2 <.2 |" * 4 + gal * 3 + "1.2' 1.2' 1.2' 1.2' 1.1 1.1 1.1 1.1 5.4", vel=0.9)

    d = s.drums('noise', voices={'k': 'chipkick', 's': [('chipnoise', {'dec': 0.12, 'rate': 14000}), ('chiptom', {'f0': 210, 'gain': 0.5})], 'h': ('chipnoise', {'dec': 0.025, 'rate': 44100}), 'o': ('chipnoise', {'dec': 0.10, 'rate': 44100}),
                'cr': ('chipnoise', {'dec': 0.55, 'rate': 30000}), 't1': ('chiptom', {'f0': 260}), 't3': ('chiptom', {'f0': 190}), 't5': ('chiptom', {'f0': 130})},
                levels=dict(k=-19, s=-21, h=-30, cy=-29, t=-22), human=(0, 0.04), rev=dict(k=None, s=-24, h=None, cy=-22, t=-24), eq=dict(h=[('hp', 3000), ('lp', 12000)], s=[('lp', 10500)], cy=[('hp', 900), ('lp', 10000)]))
    d.grid(0, 16, k="X..x..x.X..x..x.", s="....X.......X..g", h="x.x.x.x.x.x.x.x.", o="..............o.")
    d.grid(16, 8, k="X...X...X...X...", s="....X.......X.g.", h="x.xgx.xgx.xgx.xg")
    d.grid(24, 4, k="X.....X.X.......", s="....X.......X...", h="x...x...x...x...")
    d.grid(28, 4, k="X..x..x.X..x..x.", s="....X.......X..g", h="x.x.x.x.x.x.x.x.")
    for b in (0, 8, 16, 24):
        d.grid(b, 1, cr="X...............")
    d.fill(7, dict(k="X...X...X...X...", s="X.X.X.X.x.x.xxxx"))
    d.fill(15, dict(k="X..x....X.......", s="....X...", t1="........xx......", t3="..........xx....", t5="............XX.."))
    d.fill(23, dict(k="X...X...X.......", s="....X...X.X.XXXX"))
    d.fill(31, dict(k="X.X.X.X.X...X...", s="X.X.X.X.xxxxXXXX"))
    s.master = dict(space='room', wet=0, match=0.45, tilt=[0, -1, -1, -0.5, 0.5, 1, 1, 0.5, 0, 0])
    return s
