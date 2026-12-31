"""Lobby: funky variety-show band in E flat. Horn hook, clavinet answers, a suaver bridge for the alto."""
from engine.score import Song


def compose():
    s = Song('lobby', 112, 24, swing16=0.56)
    s.chords(0, 'Eb9 | Ab13 | Eb9 | Db9 C7#9 | Fm9 | Bb13 | Eb6 Cm7 | Fm9 Bb13')
    s.chords(8, 'Eb9 | Ab13 | Eb9 | Db9 C7#9 | Fm9 | Bb13 | Eb6 Cm7 | Eb6 Eb9')
    s.chords(16, 'Abmaj9 | Adim7 | Eb6/Bb | C7#9 | Fm9 | Abm6 | Gm7 C7b9 | Fm7 Bb13')

    hook = """
      r.2 Bb4.1 C5.1 Eb5.2' Eb5.2' r.1 G5.2 F5.1 Eb5.2' r.2 |
      r.2 F5.1 Gb5.1 F5.2' Eb5.2' r.1 C5.3 r.4 |
      r.2 Bb4.1 C5.1 Eb5.2' Eb5.2' r.1 G5.2 Ab5.1 Bb5.2!' r.2 |
      Ab5.2 F5.1 Ab5.3 F5.2 G5.2 Eb5.1 E5.3 C5.2' |
      C5.2 Ab5.3! G5.1 F5.2' r.1 C5.2 Eb5.1 F5.2' r.2 |
      D5.2 Ab5.3! G5.1 F5.2' r.1 D5.2 F5.1 G5.2' r.2 |
    """
    lead = s.part('trumpet', inst=['M:0:56', ('M:0:61', 0.5)], level=-18.5, rev=-17, pan=-0.12, vib=(38, 0.25), gate=0.88,
                  fx=[('hp', 180), ('pk', 1100, 2, 0.8), ('pk', 3000, -2, 1), ('hs', 8000, -3), ('drive', 2)])
    lead.play(0, hook + "Bb5.3! G5.1 r.1 F5.1 Eb5.2 r.1 C5.1 Eb5.2 G5.4 | F5.6v r.2 D5.1 F5.1 r.1 G5.1! r.4", vel=0.82)
    lead.play(8, hook + "Bb5.3! G5.1 r.1 Ab5.1 Bb5.2 r.1 C6.1 Bb5.2 G5.4 | Eb5.2' Bb5.2' Ab5.4 Eb6.8v", vel=0.86)
    lead.play(20, "r.16 | r.16 | r.16 | r.8 [D5 Ab5].2!' r.2 [D5 Bb5].1! [D5 Bb5].1! r.2", vel=0.85)

    low = s.part('horns', inst=['M:0:66', ('M:0:57', 0.8)], level=-22, rev=-18, pan=0.22, gate=0.85, fx=[('hp', 130), ('pk', 350, -2, 0.8), ('hs', 6000, -3)])
    low.harmonise(lead, (0, 16), min_gap=3)
    low.play(16, "r.6 [C4 Eb4].2' r.8 | r.6 [C4 Eb4].2' r.4 [Eb4 A4].2' r.2 | r.6 [Bb3 Eb4].2' r.8 | r.6 [Bb3 E4].2' r.4 [E4 Bb4].2' r.2", vel=0.7)
    low.play(20, "[C4 Ab4].14 r.2 | [B3 Ab4].14 r.2 | [Bb3 F4].8 [Bb3 E4].8 | [Ab3 F4].8 [Ab3 D4].2!' r.2 [Ab3 D4].1! [Ab3 D4].1! r.2", vel=0.62)

    sax = s.part('alto', inst='M:0:65', level=-19, rev=-16, pan=-0.1, vib=(46, 0.22), gate=0.96, delay=(3, 0.25, -20), fx=[('hp', 200), ('pk', 2800, -3, 1), ('hs', 7000, -3), ('drive', 2)])
    sax.play(16, """
      C6.4^ Bb5.2 G5.2~ r.2 Eb5.2 F5.2 G5.2 |
      A5.6v Gb5.2 r.2 Eb5.2 Gb5.2 A5.2 |
      Bb5.3 C6.1 Bb5.2 G5.2 r.2 Eb5.2 G5.2 Bb5.2 |
      E5.4^ G5.2 Bb5.2 r.1 C6.1 Bb5.2 G5.2 E5.2 |
      Ab5.4^ G5.2 F5.2 r.2 C5.2 F5.2 Ab5.2 |
      B5.4^ Ab5.2 F5.2 r.2 Eb5.2 F5.2 Ab5.2 |
      Bb5.3 A5.1 Bb5.2 D6.2 Db6.2 Bb5.2 G5.2 E5.2 |
      F5.2 Ab5.2 C6.4v r.8
    """, vel=0.78)

    bass = s.part('bass', inst='M:0:36', lo=31, level=-19, rev=None, mono=True, human=(3, 0.05), fx=[('hp', 38), ('pk', 95, 2, 0.9), ('pk', 800, 2, 0.8), ('hs', 4500, -5), ('comp', 2, 4, 0.01, 0.12), ('drive', 3)])
    whole = "1.3 1.1' r.2 8.1' 7.1 r.2 5.1 6.1 7.2 <.2 |"
    split = "1.3 1.1' r.1 8.1' 5.1 <.1 1.2 1.1' r.1 5.1 8.1 <.2 |"
    six = "1.3 1.1' r.1 8.1' 6.1 <.1 1.2 1.1' r.1 5.1 8.1 <.2 |"
    for b in (0, 8):
        bass.play(b, whole * 3 + split + whole * 2 + six + split, vel=0.82)
    bass.clear(15)
    bass.play(15, "1.2' r.2 5.2' r.2 1.3 8.1' 7.2 <.2", vel=0.85)
    bass.play(16, """
      1.4 r.2 5.2' 8.3 5.1' 3.2 <.2 | 1.4 r.2 3.2' 5.3 3.1' 1.2 <.2 | 1.4 r.2 1.2' 3.3 1.1' _5.2 <.2 | 1.4 r.2 5.2' 8.3 7.1' 5.2 <.2 |
      1.4 r.2 5.2' 8.3 7.1' 5.2 <.2 | 1.4 r.2 5.2' 8.3 5.1' 3.2 <.2 | 1.3 5.1' 7.2 <.2 1.3 5.1' 7.2 <.2 | 1.2 5.2 8.2 <.2 1.2!' r.2 1.1! 1.1! r.2
    """, vel=0.8)

    clav = s.part('clav', inst='M:0:7', level=-25.5, rev=-26, pan=-0.45, gate=0.6, human=(4, 0.08), fx=[('hp', 260), ('wah', 500, 2300, 2.6), ('hs', 6000, -3), ('drive', 3)])
    clav.comp(0, 15, "x.gx..o.g.x.go.. x.gx..ox..g.x.g.", n=3, lo=58, hi=74, vel=0.72)
    clav.comp(16, 7, "..x..g..x.g...x. ..x..g.x..g.x...", n=3, lo=60, hi=76, vel=0.6)
    answers = s.part('organ', inst='M:0:17', level=-23, rev=-18, pan=0.35, gate=0.8, fx=[('hp', 240), ('chorus', 5.8, 0.35, 5, 0.5), ('drive', 5), ('hs', 5000, -4)])
    answers.play(1, "r.12 Eb5.1 Gb5.1g Ab5.1 Bb5.1 | r.16 | r.16 | r.12 C5.1 Eb5.1 F5.1 G5.1 | r.16 | r.16 | r.12 [D5 Bb5].1! [C5 Ab5].1 [Bb4 F5].2'", vel=0.75)
    answers.play(9, "r.12 Eb5.1 Gb5.1g Ab5.1 Bb5.1 | r.16 | r.16 | r.12 C5.1 Eb5.1 F5.1 G5.1 | r.16", vel=0.75)
    pad = s.part('organ_pad', inst='M:0:16', level=-31, rev=-14, pan=0.2, fx=[('hp', 280), ('chorus', 0.8, 1.8, 7, 0.5), ('hs', 3500, -6)])
    pad.pad(0, 24, n=3, lo=55, hi=70, vel=0.55)
    strings = s.part('strings', inst='M:0:48', level=-24.5, rev=-13, pan=0.1, shift=-60, fx=[('hp', 250), ('pk', 2600, -3, 0.8), ('hs', 7000, -3)])
    strings.play(16, "[Eb5 C6].14 r.2 | [Eb5 C6].14 r.2 | [Eb5 Bb5].14 r.2 | [E5 Bb5].8 [G5 C6].8 | [C5 Ab5].14 r.2 | [B4 Ab5].14 r.2 | [D5 F5].8 [Db5 E5].8 | [C5 F5].8 r.8", vel=0.6)
    gtr = s.part('guitar', inst='M:8:28', level=-27.5, rev=-24, pan=0.5, gate=0.45, human=(4, 0.08), fx=[('hp', 320), ('phaser', 0.35), ('pk', 2500, -2, 0.8), ('hs', 6500, -4)])
    gtr.comp(0, 23, "..g.x..g..gxx.g. ..g.x.g..xg.x.g.", n=3, lo=63, hi=79, vel=0.7)

    d = s.drums('kit', kit='M:1', voices={'k': ['sf', ('thump', {'gain': 0.8})], 's': ['sf', ('snare', {'gain': 0.35, 'dec': 0.12})]}, lay={'s': 4}, levels=dict(k=-20, s=-19.5, h=-30.5))
    a = dict(k="X..o......x..o.. X.o....x..x.....", s="....X..g.g..X..g ....X..g.g..X.g.", h="x.oxx.oxx.oxx... x.oxx.oxx.oxx.ox", o=".............x.. ................")
    d.grid(0, 16, a)
    d.grid(16, 8, k="X.....x.x..o....", s="....X..g....X.g.", ride="x.x.x.xox.x.x.xo", p="....x.......x...")
    d.grid(0, 1, cr="X...............")
    d.grid(16, 1, cr2="X...............")
    d.fill(7, dict(s="..xgx.x.X", k="x.....x.x", h=".........", o="........x"[:9]), at=7, keep=('cr',))
    d.fill(15, dict(k="X...X...X.......", s="........X.ggxxXX", t2="............x...", cr="........X......."))
    d.fill(23, dict(k="X..x..x.X...XX..", s="....X.g.X...XX..", h="x.x.x.x.........", cr2="............X...", t4=".........."+"o....."[:6]))
    pc = s.drums('perc', levels=dict(pc=-29, h=-32))
    pc.grid(0, 16, cg1="..x...x...x...x.", cg2="...g.x.g...g.x.g", cg3="x.......x......x", tamb="....x.......x...")
    pc.grid(16, 7, cow="x...x...x...x...", cg1="..x...x...x...x.", cg2="...g.x.g...g.x.g", shk="o.xgo.xgo.xgo.xg")
    s.master = dict(space='plate', wet=-3, eq=[('hs', 9000, 1.0)])
    return s
