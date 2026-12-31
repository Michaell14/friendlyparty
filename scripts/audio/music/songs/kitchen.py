"""Kitchen: manouche swing in D minor, thirty-two bars AABA. Two pumping guitars, walking bass, violin and clarinet sharing the tune."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('kitchen', 168, 32, swing8=0.64)
    s.chords(0, 'Dm6 | Dm6 | A7 | A7 | Gm6 | Dm6 | Em7b5 A7 | Dm6 A7')
    s.chords(8, 'Dm6 | Dm6 | A7 | A7 | Gm6 | Dm6 | Em7b5 A7 | Dm6 D7')
    s.chords(16, 'Gm6 | C9 | F6 | D7b9 | Gm6 | E7 | A7 | A7b9')
    s.chords(24, 'Dm6 | Bb7 | A7 | A7 | Gm6 | Dm6 | Bb7 A7 | Dm6')

    a = """D5.2 F5.2 A5.2 D6.2 r.2 C#6.2 D6.2 A5.2 | B5.4^ A5.2 F5.2 D5.4 r.4 | C#5.2 E5.2 G5.2 A5.2 r.2 Bb5.2 A5.2 G5.2 | E5.4^ F5.2 E5.2 C#5.4 r.4 |
      D5.2 G5.2 Bb5.2 D6.2 r.2 E6.2 D6.2 Bb5.2 | A5.4 F5.2 D5.2 F5.4 A5.4 |"""
    vn = s.part('violin', **rack('violin', level=-18, pan=-0.12, human=(6, 0.06)))
    vn.play(0, a + "Bb5.2 A5.2 G5.2 E5.2 C#5.2 E5.2 G5.2 Bb5.2 | A5.2 G#5.2 A5.4 E5.2 F5.2 G5.2 E5.2", vel=0.82)
    cl = s.part('clarinet', **rack('clarinet', level=-18, pan=0.12, human=(6, 0.06)))
    cl.play(8, a + "Bb5.2 A5.2 G5.2 E5.2 C#5.2 E5.2 G5.2 Bb5.2 | A5.4 r.2 D5.2 F#5.2 A5.2 C6.2 Eb6.2", vel=0.82)
    vn.play(8, "r.8 r.2 A5.2' A5.2' r.2 | r.8 r.2 F5.2 G#5.2 A5.2 | r.8 r.2 E5.2' E5.2' r.2 | r.8 r.2 G5.2 F#5.2 G5.2 | r.8 r.2 G5.2' G5.2' r.2 | r.8 A4.2 D5.2 F5.2 D5.2 | r.32", vel=0.6)
    vn.play(16, """D6.6^ Bb5.2 G5.4 Bb5.2 D6.2 | E6.4 D6.2 Bb5.2 G5.4 E5.4 | C6.6^ A5.2 F5.4 A5.2 C6.2 | Eb6.4 D6.2 C6.2 A5.4 F#5.4 |
      G5.2 F#5.2 G5.2 Bb5.2 D6.4 Bb5.4 | G#5.2 G5.2 G#5.2 B5.2 D6.4 B5.4 | {A5.8/3 C#6 E6 G6 E6 C#6} | {Bb5.8/3 A5 G5 E5 C#5 A4}""", vel=0.84)
    cl.play(16, "Bb4.8 D5.8 | Bb4.8 E5.8 | A4.8 C5.8 | F#4.8 Eb5.8 | D5.8 Bb4.8 | B4.8 G#4.8 | C#5.12 r.4 | r.16", vel=0.5)
    out = """D5.2 F5.2 A5.2 D6.2 r.2 C#6.2 D6.2 A5.2 | Ab5.4^ F5.2 D5.2 Bb4.4 r.4 | C#5.2 E5.2 G5.2 A5.2 r.2 Bb5.2 A5.2 G5.2 | E5.4^ F5.2 E5.2 C#5.4 r.4 |
      D5.2 G5.2 Bb5.2 D6.2 r.2 E6.2 D6.2 Bb5.2 | A5.4 F5.2 D5.2 F5.4 A5.4 | D6.2 Ab5.2 F5.2 Bb5.2 A5.2 G5.2 E5.2 C#5.2 | D5.2' A5.2' G5.4 D6.4v r.4"""
    vn.play(24, out, vel=0.86)
    cl.harmonise(vn, (24, 31), min_gap=3, max_gap=9, vel=0.85)
    cl.play(31, "D4.2' A4.2' G4.4 D5.4 r.4", vel=0.8)
    ac = s.part('accordion', **rack('accordion', level=-24.5, pan=0.4))
    ac.pad(16, 8, n=3, lo=57, hi=74, vel=0.5)
    ac.comp(24, 7, "......x-....x...", n=3, lo=60, hi=76, vel=0.6)

    # la pompe: short bright one and three, dry chop on two and four
    g1 = s.part('pompe', **rack('acoustic', level=-20.5, pan=-0.4, human=(3, 0.06)))
    g1.comp(0, 31, "d-u.D...d-u.D...", n=4, lo=50, hi=69, vel=0.72, strum=0.09, gate=0.42)
    g1.play(31, "[D4 F4 A4 B4].2' r.2 [D4 F4 A4 B4].4 [D4 F4 A4 B4].4 r.4", vel=0.75)
    g2 = s.part('pompe2', **rack('nylon', level=-23.5, pan=0.45, human=(4, 0.07)))
    g2.comp(0, 31, "d...D...d...D.u.", n=4, lo=52, hi=71, vel=0.7, strum=0.08, gate=0.36)
    fil = s.part('guitar', **rack('nylon', inst='M:0:25', level=-21, pan=0.25, fx=[('hp', 160), ('pk', 1800, 2, 0.8), ('hs', 6000, -1)]))
    fil.play(1, "r.8 r.4 {A4.4/3 D5 F5} | r.16 | r.8 A4.2 C#5.2 E5.2 G5.2 | r.16 | r.16 | r.16 | r.16", vel=0.75)
    fil.play(17, "r.8 r.2 C5.2 E5.2 G5.2 | r.16 | r.16 | r.16 | r.16 | r.16 | r.16", vel=0.7)

    bass = s.part('bass', **rack('upright', level=-18.5, human=(4, 0.06)))
    w1, w2, w3 = "1.4 3.4 5.4 6.4 |", "8.4 7.4 5.4 <.4 |", "1.4 3.4 5.4 <.4 |"
    sp = "1.4 5.4 1.4 <.4 |"
    head = "1.4 3.4 5.4 6.4 | 8.4 6.4 5.4 <.4 | 1.4 3.4 5.4 7.4 | 8.4 7.4 5.4 <.4 | 1.4 3.4 5.4 <.4 | 1.4 3.4 5.4 <.4 |"
    bass.play(0, head + sp + sp, vel=0.85)
    bass.play(8, head + sp + sp, vel=0.85)
    bass.play(16, w3 * 6 + "1.4 3.4 5.4 7.4 | 8.4 5.4 3.4 <.4", vel=0.87)
    bass.play(24, w3 * 2 + "1.4 3.4 5.4 7.4 | 8.4 7.4 5.4 <.4 |" + w3 * 2 + sp + "1.4 5.4 1.4 r.4", vel=0.88)

    d = s.drums('kit', kit='M:40', levels=dict(k=-28, s=-27, h=-33, cy=-33), rev=dict(s=-18))
    d.grid(0, 32, s="g...o.g.g...o.g.", k="o...o...o...o...")
    d.grid(16, 16, p="....x.......x...", ride="x...x.o.x...x.o.")
    d.fill(31, dict(s="o.o.x...x.......", k="x.x.x...x......."))
    s.master = dict(space='room', wet=0)
    return s
