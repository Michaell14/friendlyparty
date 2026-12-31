"""Action B: surf rock in E minor. Double-picked guitar in a tank of spring reverb, combo organ, honking tenor, toms."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('action_b', 164, 32)
    s.chords(0, 'Em | Em | Am | Em | C7 | B7 | Em | B7')
    s.chords(8, 'Em | Em | Am | Em | C7 | B7 | Em | Em')
    s.chords(16, 'G | D | Am7 | Em | G | D | C7 | B7')
    s.chords(24, 'Em | F | Em | F | G | F | B7 | B7')

    a = """
      B4.4% E5.4% F#5.2% G5.2% F#5.2% E5.2% | G5.4% F#5.2% E5.2% B4.8% |
      C5.4% E5.4% A5.2% B5.2% A5.2% G5.2% | E5.2% F#5.2% G5.2% F#5.2% E5.8% |
      E5.4% G5.4% Bb5.4% A5.2% G5.2% | F#5.4% A5.4% D#5.4% F#5.4% |"""
    g = s.part('surf', **rack('twang', level=-18, roll=1))
    g.play(0, a + "G5.2% F#5.2% E5.2% D#5.2% E5.4% B4.4% | D#5.2% E5.2% F#5.2% A5.2% B5.4!\\ r.4", vel=0.9)
    g.play(8, a + "G5.2% F#5.2% E5.2% D#5.2% E5.4% G5.4% | E5.2' B5.2' A5.4 E6.8v\\", vel=0.92)
    g2 = s.part('surf2', **rack('twang', level=-23, pan=0.45, roll=1))
    g2.harmonise(g, (8, 15), min_gap=3, max_gap=6, vel=0.9)
    # chorus: the tenor takes over, guitar answers
    sx = s.part('tenor', **rack('tenor', level=-18.5, pan=0, fx=[('hp', 140), ('pk', 2500, -2, 1), ('hs', 7000, -3), ('drive', 9)]))
    sx.play(16, """
      D5.4^ B4.2 D5.2 G5.4 r.2 D5.2 | F#5.4^ D5.2 F#5.2 A5.4 r.2 F#5.2 | E5.2 G5.2 A5.4 C6.2 A5.2 G5.2 E5.2 | G5.6^ E5.2 B4.4v r.4 |
      D5.4^ B4.2 D5.2 G5.2 A5.2 B5.4 | A5.4 F#5.2 D5.2 F#5.4 A5.4 | G5.4 E5.2 G5.2 C6.4v Bb5.2 G5.2 | A5.4! F#5.4! D#5.4! B4.4!""", vel=0.9)
    g.play(19, "r.8 E4.2 G4.2 B4.2 E5.2", vel=0.75)
    # middle: low twang over the phrygian change
    low = "{0} r.8"
    g.play(24, """
      E3.4 G3.2 A3.2 Bb3.2 A3.2 G3.2 E3.2 | F3.4 A3.2 C4.2 D4.2 C4.2 A3.2 F3.2 | E3.4 G3.2 A3.2 Bb3.2 A3.2 G3.2 E3.2 | F3.4 A3.2 C4.2 F4.8v |
      G3.4 B3.2 D4.2 E4.2 D4.2 B3.2 G3.2 | F3.4 A3.2 C4.2 D4.2 C4.2 A3.2 F3.2 | D#4.2% F#4.2% A4.2% C5.2% B4.2% A4.2% F#4.2% D#4.2% | B4.2% C5.2% D#5.2% F#5.2% A5.4% B5.4%!""", vel=0.95)

    org = s.part('organ', **rack('organ', inst='M:8:17', level=-22.5, fx=[('hp', 260), ('tremolo', 6.8, 0.35, 0.6), ('drive', 4), ('hs', 5000, -4)]))
    org.comp(0, 16, "....x.x.....x.x.", n=3, lo=62, hi=77, vel=0.55, rootless=False, gate=0.6)
    org.comp(16, 7, "x-..x.x.x-..x.x.", n=3, lo=62, hi=79, vel=0.72, rootless=False, gate=0.7)
    org.play(24, "[E5 G5 B5].2' r.14 | [F5 A5 C6].2' r.14 | [E5 G5 B5].2' r.14 | [F5 A5 C6].2' r.6 [F5 A5 C6].2' r.2 [F5 A5 C6].2' r.2 | [G5 B5 D6].2' r.14 | [F5 A5 C6].2' r.14 | [D#5 F#5 A5].16 | [D#5 A5 B5].12 r.4", vel=0.85)
    rh = s.part('rhythm', **rack('clean', level=-24, pan=0.5, fx=[('hp', 170), ('tremolo', 10.93, 0.55), ('hs', 5500, -2)]))
    rh.comp(0, 24, "x...x...x...x...", n=4, lo=52, hi=71, vel=0.7, strum=0.08, rootless=False)
    tp = s.part('trumpets', **rack('trumpet', level=-21.5, pan=0.2))
    tp.play(20, "[B4 D5].2' [B4 D5].2' r.12 | [A4 D5].2' [A4 D5].2' r.12 | [Bb4 E5].8v [C5 G5].8v | [D#5 F#5].4! [D#5 F#5].4! [F#5 A5].4! [F#5 B5].4!", vel=0.75)

    bass = s.part('bass', **rack('picked', level=-18))
    run, turn = "1.2 1.2 3.2 3.2 5.2 5.2 3.2 <.2 |", "1.2 1.2 5.2 5.2 8.2 5.2 3.2 <.2 |"
    bass.play(0, (run + turn) * 4, vel=0.85)
    bass.play(8, (run + turn) * 3 + run + "1.2 1.2 5.2 5.2 8.4 r.4", vel=0.87)
    bass.play(16, (run + turn) * 3 + turn + "1.4! 1.4! 3.4! 5.4!", vel=0.87)
    bass.play(24, """E2.4 G2.2 A2.2 Bb2.2 A2.2 G2.2 E2.2 | F2.4 A2.2 C3.2 D3.2 C3.2 A2.2 F2.2 | E2.4 G2.2 A2.2 Bb2.2 A2.2 G2.2 E2.2 | F2.4 A2.2 C3.2 F3.4 C3.4 |
      G2.4 B2.2 D3.2 E3.2 D3.2 B2.2 G2.2 | F2.4 A2.2 C3.2 D3.2 C3.2 A2.2 F2.2 | B1.2 B1.2 B1.2 B1.2 B1.2 B1.2 B1.2 B1.2 | B1.2 B1.2 D#2.2 D#2.2 F#2.2 F#2.2 A2.2 A2.2""", vel=0.85)

    d = s.drums('kit', kit='M:8', voices={'k': ['sf', 'thump'], 's': ['sf', ('snare', {'gain': 0.35, 'dec': 0.13})]}, levels=dict(k=-20, s=-19.5, h=-29.5, cy=-29, t=-20.5), rev=dict(s=-14, t=-14))
    surf = dict(k="X.......X..x....", s="....X.X.....X...", ride="X.x.X.x.X.x.X.x.")
    d.grid(0, 16, surf)
    d.grid(16, 8, k="X...x...X...x...", s="....X.......X.X.", o="x...x...x...x...", p="..x...x...x...x.")
    d.grid(24, 6, k="X.......X.......", t5="x.xxX.x.x.xxX.x.", t2="..........x...X.", p="x...x...x...x...")
    d.grid(30, 2, k="X...X...X...X...", s="oooooooooxxxxxxx xxxxxxxxXXXXXXXX")
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr'), (20, 'cr2'), (24, 'cr')):
        d.grid(b, 1, **{c: "X..............."})
    d.fill(3, dict(k="X.......X.......", s="....X.X.xxxxX...", ride="X.x.X.x........."))
    d.fill(7, dict(k="X.......X.......", s="....X.X.XXXX....", t2="............XX..", t5="..............XX"))
    d.fill(11, dict(k="X.......X.......", s="....X.X.xxxxX...", ride="X.x.X.x........."))
    d.fill(15, dict(k="X...X...X.......", s="XXXXXXXXX.......", t2="..........xx....", t4="............xx..", t6="..............XX"))
    d.fill(23, dict(k="X...X...X...X...", s="X...X...X...XXXX", cr2="X...X...X...X..."))
    s.master = dict(space='room', wet=0)
    return s
