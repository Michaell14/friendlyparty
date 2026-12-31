"""Western: a lonely whistle over a gallop in E minor, twang in the gaps, mariachi trumpets for the wide shot."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('western', 116, 24)
    s.chords(0, 'Em | Em | G | D | Am | Em | B7 | Em')
    s.chords(8, 'C | G | D | Em | C | G | Am | B7')
    s.chords(16, 'Em | Em | G | D | Am | C | B7 | Em')

    a = "B5.6 A5.1 G5.1 E5.8v | r.2 E5.1 F#5.1 G5.2 A5.2 B5.8v | D6.6 B5.2 G5.8v | r.2 A5.1 B5.1 A5.2 F#5.2 D5.8v | C6.6 B5.1 A5.1 E5.8v |"
    wh = s.part('whistle', line=dict(osc='whistle', glide=0.05, attack=0.035, release=0.09, vibrato=(5.6, 32, 0.22), drift=0.04, scoop=0.6), level=-19, rev=-11, pan=-0.05, human=(8, 0.05), gate=0.97, delay=(4, 0.25, -17), fx=[('hp', 300), ('hs', 7000, -4)])
    wh.play(0, a + "r.2 G5.1 A5.1 B5.2 G5.2 E5.8v | F#5.4 A5.4 D#5.4 F#5.4 | E5.12v r.4", vel=0.8)
    wh.play(16, a + "r.2 G5.1 A5.1 B5.2 C6.2 G5.8v | F#5.4 A5.4 D#5.4 F#5.4 | E5.10v r.6", vel=0.85)

    tw = s.part('twang', **rack('twang', level=-20, pan=0.25, inst=['M:0:27', ('M:0:25', 0.5)]))
    tw.play(0, "r.8 r.2 E3.1 G3.1 A3.2 B3.2 | E4.4v r.12 | r.8 r.2 G3.1 A3.1 B3.2 D4.2 | F#4.4v r.12 | r.8 r.2 A3.1 B3.1 C4.2 E4.2 | G4.4v r.12 | r.16 | r.4 E4.2' B4.2' A4.4 E5.4v", vel=0.9)
    tw.play(8, "C3.6 G3.2 E4.8v | G3.6 D4.2 B4.8v | D3.6 A3.2 F#4.8v | E3.6 B3.2 G4.8v | C3.6 G3.2 E4.8v | G3.6 D4.2 B4.8v | A3.6 E4.2 C5.8v | B3.4 D#4.4 F#4.4 A4.4", vel=0.72)
    tw.play(16, "r.8 r.2 E3.1 G3.1 A3.2 B3.2 | E4.4v r.12 | r.8 r.2 G3.1 A3.1 B3.2 D4.2 | F#4.4v r.12 | r.8 r.2 A3.1 B3.1 C4.2 E4.2 | G4.4v r.12 | r.16 | r.4 E4.2' B4.2' A4.4 E5.4v", vel=0.92)
    tp = s.part('trumpet', **rack('trumpet', level=-18.5, pan=-0.1))
    tp.play(8, """E5.6 G5.2 C6.6 B5.1 A5.1 | B5.4 G5.2 A5.2 B5.8v | F#5.6 A5.2 D6.6 C6.1 B5.1 | B5.4 G5.2 F#5.2 E5.8v |
      E5.6 G5.2 C6.4 E6.4 | D6.6 B5.2 G5.8v | A5.4 C6.4 E6.4 C6.4 | B5.4 A5.4 F#5.4 D#5.4""", vel=0.86)
    t2 = s.part('trumpet2', **rack('trumpet', level=-21.5, pan=0.2))
    t2.harmonise(tp, (8, 16), min_gap=3, max_gap=8)
    tp.play(16, "r.12 G5.1 F#5.1 E5.2' | r.16 | r.12 B5.1 A5.1 G5.2' | r.16 | r.12 C6.1 B5.1 A5.2' | r.16 | r.16 | r.16", vel=0.65)
    ch = s.part('choir', **rack('choir', level=-23.5))
    ch.play(8, "[G4 C5 E5].16 | [G4 B4 D5].16 | [F#4 A4 D5].16 | [G4 B4 E5].16 | [G4 C5 E5].16 | [G4 B4 D5].16 | [A4 C5 E5].16 | [F#4 B4 D#5].12 r.4", vel=0.75)
    ch.play(16, "[G4 B4 E5].16 | [G4 B4 E5].16 | [G4 B4 D5].16 | [F#4 A4 D5].16 | [A4 C5 E5].16 | [G4 C5 E5].16 | [F#4 A4 D#5].16 | [G4 B4 E5].12 r.4", vel=0.5)
    st = s.part('strings', **rack('strings_hi', level=-23))
    st.play(8, "C6.16 | B5.16 | D6.16 | B5.16 | E6.16 | D6.16 | C6.16 | D#6.8 B5.8", vel=0.6)
    hm = s.part('harmonica', **rack('harmonica', level=-23, pan=0.35))
    hm.play(1, "r.8 [G4 B4].6v r.2 | r.16 | r.8 [F#4 A4].6v r.2 | r.16 | r.8 [E4 G4].6v r.2 | [D#4 A4].14 r.2", vel=0.75)
    bl = s.part('bell', **rack('bells', level=-25))
    bl.play(0, "E4.16", vel=0.7)
    bl.play(8, "C5.16 | r.48 | C5.16", vel=0.6)
    bl.play(16, "E4.16", vel=0.75)

    gt = s.part('guitar', **rack('acoustic', level=-23.5, pan=-0.4))
    gt.comp(0, 24, "d.gud.gud.gud.gu", n=4, lo=52, hi=69, vel=0.66, strum=0.07, gate=0.55, rootless=False)
    bj = s.part('banjo', **rack('banjo', level=-26.5))
    bj.arp(16, 7, [0, 2, 3, 1, 2, 3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2], step=1, n=4, lo=59, hi=76, vel=0.6, rootless=False)
    bass = s.part('bass', **rack('upright', level=-19.3))
    bass.play(0, "1.3 1.1 _5.4 1.3 1.1 _5.4 |" * 7 + "1.3 1.1 _5.4 1.4 <.4", vel=0.82)
    bass.play(8, "1.3 1.1 5.4 1.3 1.1 5.2 <.2 |" * 7 + "1.4 3.4 5.4 <.4", vel=0.85)
    bass.play(16, "1.3 1.1 _5.4 1.3 1.1 _5.4 |" * 7 + "1.3 1.1 _5.4 1.4 _5.4", vel=0.85)
    tm = s.part('timpani', **rack('timpani', level=-24))
    tm.play(7, "r.8 B2.8% | C3.4! r.12", vel=0.7)
    tm.play(15, "B2.16% | E3.4! r.12", vel=0.75)

    d = s.drums('kit', kit='M:0', voices={'clap': 'whip'}, levels=dict(k=-22, s=-23, h=-31, cy=-30, t=-24), rev=dict(s=-13))
    d.grid(0, 8, k="x.......x.......", s="o.ggx.ggo.ggx.gg")
    d.grid(8, 8, k="x.....x.x.....x.", s="o.ggX.ggo.ggX.gg", tamb="....x.......x...")
    d.grid(16, 8, k="x.......x.....x.", s="o.ggx.ggo.ggx.gg", tamb="....o.......o...")
    d.grid(8, 1, cr="x...............")
    d.grid(16, 1, cr2="x...............")
    d.fill(7, dict(k="x.......x.......", s="o.ggx.ggx.xxxxXX"))
    d.fill(15, dict(k="x...x...x...x...", s="X...X...X.X.XXXX"))
    d.fill(23, dict(k="x.......x.......", s="o.ggx.ggo.xxo.xx"))
    p = s.drums('perc', voices={'clap': 'whip'}, levels=dict(pc=-26, s=-25), pans={'wb1': -0.3, 'wb2': -0.15, 'clap': 0.35}, rev=dict(s=-10))
    p.grid(0, 24, wb1="x...x...x...x...", wb2="..oo..oo..oo..oo")
    p.grid(3, 1, clap="....X...........")
    p.grid(11, 1, clap="........X.......")
    p.grid(19, 1, clap="....X...........")
    s.master = dict(space='hall', wet=-1)
    return s
