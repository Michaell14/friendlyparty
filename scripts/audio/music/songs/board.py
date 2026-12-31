"""Standings map: a cheerful adventurer's stroll, with a wide horn tune when the view opens up."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('board', 108, 24)
    s.chords(0, 'C | D/C | Fmaj7 | G | Am7 | D9 | Fmaj7 Fm6 | C G7')
    s.chords(8, 'C | D/C | Fmaj7 | E7 | Am7 | Abmaj7 | C/G G7 | Csus2:2 C:2')
    s.chords(16, 'Ab | Bb/Ab | Gm7 | Cm7 | Fm9 | Bb13 | Ebmaj7 | Dm7b5 G7b9')

    a = """G4.2 C5.2 D5.2 E5.2 r.1 E5.1 D5.2 E5.2 G5.2 | F#5.4 D5.2 A4.2 r.2 A4.2 D5.2 F#5.2 | A5.3 G5.1 F5.2 E5.2 r.2 C5.2 F5.2 A5.2 |"""
    one = a + """G5.4 D5.2 B4.2 D5.6 r.2 | C6.3 B5.1 A5.2 G5.2 r.2 E5.2 A5.2 C6.2 | A5.3 B5.1 A5.2 F#5.2 r.2 D5.2 F#5.2 A5.2 |
      G5.2 A5.2 C6.4 Ab5.2 F5.2 D5.2 F5.2 | E5.4 C5.2 E5.2 D5.2 B4.2 G4.4"""
    two = a + """G#5.4 E5.2 B4.2 D5.2 E5.2 G#5.2 B5.2 | C6.3 B5.1 A5.2 G5.2 r.2 E5.2 A5.2 C6.2 | C6.3 Bb5.1 C6.2 Eb6.2 r.2 C6.2 Bb5.2 Ab5.2 |
      G5.4 E5.2 C5.2 F5.2 D5.2 B4.2 D5.2 | C5.2' G5.2' F5.4 C6.6 r.2"""
    fl = s.part('flute', **rack('flute', level=-19.5))
    fl.play(0, one, vel=0.8)
    fl.play(8, two, vel=0.85)
    ob = s.part('oboe', **rack('oboe', level=-22.5))
    ob.harmonise(fl, (8, 15), below=True, min_gap=3, max_gap=8, vel=0.8)
    gl = s.part('glock', **rack('glock', level=-28))
    gl.play(3, "r.8 r.2 G5.1 B5.1 D6.2 G6.2 | r.48 | r.12 G5.2' G5.2'", vel=0.6)
    gl.play(8, two, vel=0.5)
    hn = s.part('horn', **rack('horn', level=-19, pan=0.1))
    hn.play(16, """
      Eb4.6 C4.2 Ab3.4 C4.4 | F4.6 D4.2 Bb3.4 D4.4 | Bb4.6 A4.2 G4.4 D4.4 | Eb4.4 D4.2 Eb4.2 G4.8 |
      Ab4.6 G4.2 F4.4 C4.4 | G4.6 F4.2 D4.4 F4.4 | G4.4 Bb4.4 D5.4 C5.2 Bb4.2 | C5.4 Ab4.4 F4.2 D4.2 B3.2 G3.2""", vel=0.85)
    hn.play(8, "E4.12 r.4 | F#4.12 r.4 | A4.12 r.4 | G#4.12 r.4 | A4.12 r.4 | Ab4.12 r.4 | G4.8 F4.8 | G4.4 F4.4 E4.8", vel=0.5)
    st = s.part('strings', **rack('strings_hi', level=-22, pan=-0.25))
    st.play(16, "[C5 Eb5].16 | [D5 F5].16 | [D5 F5].16 | [Eb5 G5].16 | [C5 Ab5].16 | [D5 G5].16 | [D5 G5].8 [G5 Bb5].8 | [F5 Ab5].8 [D5 F5].8", vel=0.62)
    hp = s.part('harp', **rack('harp', level=-24.5))
    hp.arp(16, 7, [0, 2, 4, 5, 6, 5, 4, 2], step=2, n=4, lo=52, hi=70, vel=0.6)

    tb = s.part('bass', **rack('tuba', level=-19.5))
    step2 = "1.3 r.1 r.4 _5.3 r.1 r.4 |"
    tb.play(0, step2 * 6 + "1.3 r.5 1.3 r.5 | 1.3 r.5 1.3 r.1 5.2 <.2", vel=0.8)
    tb.play(8, step2 * 6 + "1.3 r.5 1.3 r.5 | 1.3 r.5 1.3 r.5", vel=0.8)
    ub = s.part('bass2', **rack('upright', level=-21))
    ub.play(0, ("1.3 r.1 3.2 r.2 5.3 r.1 3.2 <.2 |") * 6 + "1.3 r.1 5.2 <.2 1.3 r.1 5.2 <.2 |" * 2, vel=0.75)
    ub.play(8, ("1.3 r.1 3.2 r.2 5.3 r.1 3.2 <.2 |") * 6 + "1.3 r.1 5.2 <.2 1.3 r.1 5.2 <.2 | 1.3 r.1 5.2 r.2 8.3 r.1 r.4", vel=0.75)
    ub.play(16, ("1.6 1.2 5.4 8.2 <.2 |") * 7 + "1.4 5.2 <.2 1.4 5.2 <.2", vel=0.78)
    pz = s.part('pizz', **rack('pizz', level=-23.5))
    pz.comp(0, 16, "....x.x.....x...", n=3, lo=60, hi=76, vel=0.7, rootless=False)
    pz.comp(16, 8, "..x...x...x...x.", n=3, lo=60, hi=76, vel=0.6, rootless=False)
    gt = s.part('guitar', **rack('acoustic', level=-26.5))
    gt.comp(0, 24, "d...d.u.d.u.d.u.", n=4, lo=55, hi=74, vel=0.6, strum=0.1, gate=0.8, rootless=False)
    bn = s.part('bassoon', **rack('bassoon', level=-22.5, pan=0.25))
    bn.play(3, "r.8 D4.2' C4.2' B3.2' A3.2' | r.48 | r.12 B3.2' D4.2'", vel=0.72)
    bn.play(11, "r.8 E4.2' D4.2' C4.2' B3.2'", vel=0.72)

    d = s.drums('kit', kit='M:48', levels=dict(k=-23, s=-24.5, h=-31, cy=-30, t=-24), rev=dict(s=-14))
    d.grid(0, 16, k="x.......x.......", s="..o.x.oox.o.x.oo", tri1="x...............", h="................")
    d.grid(16, 8, k="x.....x.x.......", s="g.gox.g.g.gox.gg", ride="x...x...x...x...")
    d.grid(16, 1, cr="x...............")
    d.fill(7, dict(k="x.......x.......", s="..o.x.ooxoxoxxxx"))
    d.fill(15, dict(k="x...x...x.......", s="x.o.x...x.ooxxxx", cr="........o......."))
    d.fill(23, dict(k="x.......x...x...", s="....x.oox.oxr.rX"))
    p = s.drums('perc', levels=dict(pc=-29, h=-31))
    p.grid(0, 24, wb1="x.....x...x.....", wb2="....x.......x.x.", shk="x.o.x.o.x.o.x.ox")
    s.master = dict(space='hall', wet=-3)
    return s
