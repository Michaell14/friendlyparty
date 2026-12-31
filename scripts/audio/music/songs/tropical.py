"""Tropical: soca street band in G. Steel pan tune in 3-3-2, marimba thirds, ukulele, horns, a softer turn through the minor fourth."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('tropical', 110, 24)
    s.chords(0, 'G | Em7 | Am7 | D7 | G | E7 | Am7 D7 | G')
    s.chords(8, 'G | Em7 | Am7 | D7 | G | E7 | Am7 D7 | Gsus4 G7')
    s.chords(16, 'C | Cm6 | Bm7 | E7b9 | Am7 | D7 | G/B Bbdim7 | Am7 D7')

    a = """B4.3 D5.3 G5.2 r.2 F#5.1 G5.1 D5.2' B4.2' | E5.3 G5.3 B5.2 r.2 A5.1 B5.1 G5.2' E5.2' | C5.3 E5.3 A5.2 r.2 G5.1 A5.1 E5.2' C5.2' | D5.3 F#5.3 A5.2 C6.3 A5.3 F#5.2 |
      B5.3 A5.3 G5.2 r.2 D5.1 E5.1 G5.2' D5.2' | G#5.3 F#5.3 E5.2 r.2 B4.1 D5.1 E5.2' G#5.2' | A5.3 G5.3 E5.2 F#5.3 A5.3 C6.2 |"""
    pan = s.part('steel', **rack('steel', level=-18.5))
    pan.play(0, a + "B5.2' r.1 G5.1 r.2 G5.2 G5.4% r.4", vel=0.82)
    pan.play(8, a + "G4.2' D5.2' C5.4 G5.6% r.2", vel=0.86)
    mar = s.part('marimba', **rack('marimba', level=-22, pan=0.25))
    mar.harmonise(pan, (8, 15), min_gap=3, max_gap=8, vel=0.9)
    mar.arp(16, 7, [0, 2, 1, 2, 3, 2, 1, 2], step=1, n=4, lo=55, hi=74, vel=0.6, accents=[1, .6, .6, 1, .6, .6, 1, .6], rootless=False)
    fl = s.part('flute', **rack('flute', level=-19, pan=0.05))
    fl.play(16, """E5.6 G5.2 C6.4 A5.2 G5.2 | Eb5.6 G5.2 A5.4 G5.2 Eb5.2 | D5.6 F#5.2 B5.4 A5.2 F#5.2 | G#5.6 F5.2 D5.4 B4.2 D5.2 |
      C5.3 E5.3 G5.2 A5.3 B5.3 C6.2 | D6.6v C6.2 A5.4 F#5.4 | G5.3 B5.3 D6.2 Db6.3 Bb5.3 G5.2 | A5.3 C6.3 A5.2 F#5.2' A5.2' D6.2' r.2""", vel=0.8)
    pan.play(17, "r.10 Eb5.1 G5.1 A5.1 C6.1 A5.2' | r.16 | r.10 B4.1 D5.1 F5.1 G#5.1 B5.2' | r.16 | r.8 r.2 A5.1 C6.1 D6.1 C6.1 A5.2'", vel=0.65)
    hn = s.part('brass', **rack('brass', level=-21.5, pan=0.15))
    hn.play(8, "r.8 r.2 [B4 D5].1' [B4 D5].1' [D5 G5].2'! r.2 | r.8 r.2 [B4 D5].1' [B4 D5].1' [E5 G5].2'! r.2 | r.8 r.2 [A4 C5].1' [A4 C5].1' [C5 E5].2'! r.2 | [A4 C5].6 r.2 [C5 F#5].3' [C5 F#5].3' [C5 F#5].2'", vel=0.8)
    hn.play(12, "r.8 r.2 [B4 D5].1' [B4 D5].1' [D5 G5].2'! r.2 | r.8 r.2 [B4 D5].1' [B4 D5].1' [E5 G#5].2'! r.2 | [C5 E5].6 r.2 [C5 F#5].6 r.2 | [C5 D5].2' [C5 D5].2' [C5 D5].4 [B4 F5].6 r.2", vel=0.8)
    hn.play(20, "[E4 G4 C5].8 [G4 C5 E5].8 | [F#4 A4 C5].8 [A4 C5 F#5].8 | [G4 B4 D5].8 [G4 Bb4 C#5].8 | [G4 A4 C5].6 r.2 [F#4 A4 C5].2' [F#4 A4 C5].2' [A4 C5 F#5].2'! r.2", vel=0.6)

    bass = s.part('bass', **rack('fingered', level=-18.5))
    one = "1.3 5.3 8.2 r.2 8.2' 5.2 <.2 |"
    two = "1.3 5.3 <.2 1.3 5.3 <.2 |"
    bass.play(0, one * 6 + two + "1.3 5.3 1.2 r.2 _5.2 _6.2 <.2", vel=0.85)
    bass.play(8, one * 6 + two + "1.2' 5.2' 4.4 1.2 3.2 5.2 <.2", vel=0.85)
    bass.play(16, one * 6 + two + "1.3 5.3 <.2 1.2' 3.2' 5.2' <.2", vel=0.85)
    uke = s.part('uke', **rack('uke', level=-22.5, pan=-0.4))
    uke.comp(0, 24, "o.xgo.xgo.xgo.xg", n=4, lo=60, hi=76, vel=0.7, strum=0.12, gate=0.55, rootless=False)
    org = s.part('organ', **rack('organ', level=-25.5, pan=0.4))
    org.comp(0, 16, "..x...x...x...x.", n=3, lo=60, hi=76, vel=0.55, gate=0.45, rootless=False)
    org.comp(16, 7, "x-----x-x-------", n=3, lo=60, hi=76, vel=0.4, rootless=False)
    nl = s.part('nylon', **rack('nylon', level=-24.5, pan=0.3))
    nl.comp(16, 8, "x..x..x...x.x...", n=4, lo=52, hi=70, vel=0.6, strum=0.1)

    d = s.drums('kit', kit='M:1', levels=dict(k=-20.5, s=-23, h=-29.5, cy=-30, t=-23.5))
    d.grid(0, 24, k="X..oX..oX..oX..o", s="...x..x....x..x.", h="x.o.x.o.x.o.x.o.", o="..............o.")
    d.grid(16, 7, rim="x..x..x...x.x...")
    d.mute(16, 7, lanes=['s', 'o'])
    d.grid(16, 7, k="X..oX..oX..oX..o")
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr')):
        d.grid(b, 1, **{c: "x..............."})
    d.fill(7, dict(k="X..oX..oX..oX...", s="...x..x...", t1="..........x.xx..", t3="..............x.", t5="...............x"))
    d.fill(15, dict(k="X..oX..oX.......", s="...x..x.x.xxx.X."))
    d.fill(23, dict(k="X..oX..oX...X...", s="...x..x.x.x.X.xx", o="..............x."))
    p = s.drums('perc', levels=dict(pc=-24.5, h=-29.5))
    p.grid(0, 24, cg1="..x...x...x...xx", cg2="x..g..g.x..g.g..", cg3="......x.......x.", ago1="x...x.....x.....", ago2="......x.x.....x.", shk="x.oxx.oxx.oxx.ox")
    p.grid(8, 8, tim1="....x..........x", tim2="..........x.x...")
    p.grid(16, 8, guiro="x...x.x.x...x.x.")
    s.master = dict(space='room', wet=1)
    return s
