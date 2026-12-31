"""Finale: opening number of an award show. Fanfare on the network motif, strings and brass in D, a romantic middle in F, then the tutti."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('finale', 124, 28)
    s.chords(0, 'D:1 Gadd9/D:1 D:2 | Cadd9:1 F/C:1 Cadd9:2 | Gadd9/B | A9sus4 A7')
    tune = 'Dmaj9 | F#7 | Bm7 | D9 | Gmaj7 | G#dim7 | D/A B7 | '
    s.chords(4, tune + 'Em9 A13')
    s.chords(12, 'Bbmaj7 | C/Bb | Am7 | Dm9 | Gm9 | C13 | Fmaj7 | A7sus4 A7')
    s.chords(20, tune + 'Em7 A13')

    fan = "D5.2' A5.2' G5.4 D6.8v | C5.2' G5.2' F5.4 C6.8v | B4.2' D5.2' G5.4 B5.4 D6.4 | E6.6v D6.2 C#6.2 D6.1 C#6.1 B5.2 A5.2"
    tpt = s.part('trumpets', **rack('trumpet', level=-19, pan=-0.15))
    tpt.play(0, fan, vel=0.95)
    br = s.part('brass', **rack('brass', level=-20.5, pan=0.2))
    br.play(0, "[F#4 A4 D5].2' [F#4 A4 D5].2' [G4 B4 D5].4 [F#4 A4 D5].8 | [E4 G4 C5].2' [E4 G4 C5].2' [F4 A4 C5].4 [E4 G4 D5].8 | [D4 G4].2' [D4 G4].2' [D4 G4 B4].4 [G4 B4].4 [G4 A4 D5].4 | [G4 B4 D5].8 [G4 C#5 E5].8", vel=0.85)

    melody = """
      F#5.3 E5.1 D5.2 A4.2 r.2 D5.2 E5.2 F#5.2 | E5.3 D5.1 C#5.2 A#4.2 r.2 C#5.2 E5.2 F#5.2 |
      D5.3 C#5.1 B4.2 F#4.2 r.2 B4.2 D5.2 F#5.2 | A5.4 F#5.2 E5.2 C5.4 D5.2 E5.2 |
      G5.3 F#5.1 G5.2 B5.2 r.2 D5.2 G5.2 B5.2 | B5.4 G#5.2 F5.2 D5.4 F5.2 G#5.2 |
      A5.3 B5.1 A5.2 F#5.2 D#5.2 F#5.2 A5.2 B5.2 |"""
    vl = s.part('strings', **rack('strings_hi', level=-18.3, pan=-0.1))
    vl.play(4, melody + "G5.4 B5.2 D6.2 C#6.4 r.2 A5.2", vel=0.78)
    vl.play(20, melody + "G5.2 B5.2 D6.2 E6.2 C#6.2' A5.1 A5.1 A5.2' r.2", vel=0.9, transpose=0)
    top = s.part('violins_8va', **rack('strings_hi', level=-22.5, pan=-0.3))
    top.play(20, melody + "G5.2 B5.2 D6.2 E6.2 C#6.2' A5.1 A5.1 A5.2' r.2", vel=0.75, transpose=12)
    tpt.play(20, melody + "G5.2 B5.2 D6.2 E6.2 C#6.2' A5.1 A5.1 A5.2' r.2", vel=0.85)
    # brass answers in the gaps of the tune
    stab = """r.8 r.2 [A4 C#5 E5].1' [A4 C#5 E5].1' [A4 C#5 E5].2' r.2 | r.6 [A#4 C#5 F#5].2'! r.8 | r.8 r.2 [A4 B4 D5].1' [A4 B4 D5].1' [A4 B4 D5].2' r.2 | r.6 [A4 C5 F#5].2'! r.4 [A4 C5 F#5].4 |
      r.8 r.2 [B4 D5 F#5].1' [B4 D5 F#5].1' [B4 D5 F#5].2' r.2 | r.6 [G#4 B4 F5].2'! r.4 [G#4 D5 F5].4 | r.6 [F#4 A4 D5].2'! r.6 [F#4 A4 D#5].2'! |"""
    br.play(4, stab + "[G4 B4 D5].6 r.2 [G4 C#5 F#5].6 r.2", vel=0.72)
    br.play(20, stab + "[G4 B4 E5].6 r.2 [G4 C#5 F#5].2' [G4 C#5 F#5].1' [G4 C#5 F#5].1' [G4 C#5 F#5].2'! r.2", vel=0.85)
    sax = s.part('sax', **rack('alto', level=-18.5, pan=0))
    sax.play(12, """
      A5.6^ F5.2 D5.4 F5.2 A5.2 | G5.6 E5.2 C5.4 E5.2 G5.2 | E5.6 G5.2 C6.4 A5.2 G5.2 | F5.6 A5.2 E5.4 D5.4 |
      Bb5.6^ A5.2 F5.4 D5.2 F5.2 | A5.6 G5.2 E5.4 Bb4.2 C5.2 | C5.4 F5.4 A5.4 C6.4 | D6.6v E6.2 C#6.8v""", vel=0.8)
    vl.play(12, "D5.8 F5.8 | E5.8 G5.8 | G5.8 E5.8 | C5.8 A4.8 | D5.8 Bb4.8 | E5.8 G5.8 | A5.8 E5.8 | [D5 G5].8 [E5 G5].4 [C#5 A5].4", vel=0.55)
    hn = s.part('horns', **rack('horn', level=-23))
    hn.play(4, "A3.12 C#4.4 | C#4.12 A#3.4 | B3.12 D4.4 | C4.12 A3.4 | B3.12 D4.4 | B3.12 F4.4 | F#4.8 D#4.8 | D4.8 C#4.8", vel=0.6)
    hn.play(12, "F4.16 | G4.16 | E4.16 | F4.16 | D4.16 | E4.16 | A4.8 C5.8 | D4.8 C#4.8", vel=0.55)
    hn.play(20, "A3.12 C#4.4 | C#4.12 A#3.4 | B3.12 D4.4 | C4.12 A3.4 | B3.12 D4.4 | B3.12 F4.4 | F#4.8 D#4.8 | D4.8 C#4.8", vel=0.75)
    ch = s.part('choir', **rack('choir', level=-24.5))
    ch.pad(20, 8, n=4, lo=60, hi=79, vel=0.7)
    ch.pad(0, 4, n=4, lo=60, hi=79, vel=0.6)

    bass = s.part('bass', **rack('fingered', level=-18.5))
    oct_ = "1.2 8.1' 1.1 5.2' 8.1' 1.1 1.2 8.1' 1.1 5.2 <.2 |"
    half = "1.2 8.1' 1.1 5.2' <.2 1.2 8.1' 1.1 5.2 <.2 |"
    bass.play(0, "1.2' 1.2' 1.4 1.4 8.2 5.2 | 1.2' 1.2' 1.4 1.4 8.2 5.2 | 1.4 1.4 1.4 8.4 | 1.8 1.4 5.2 <.2", vel=0.9)
    bass.play(4, oct_ * 6 + half * 2, vel=0.8)
    bass.play(12, ("1.6 1.2' 5.4 8.2 <.2 |") * 6 + "1.6 1.2' 5.4 8.2 <.2 | 1.4 1.4 1.4 5.2 <.2", vel=0.75)
    bass.play(20, oct_ * 6 + half + "1.2 5.2 8.2 <.2 1.2' 1.1 1.1 1.2' <.2", vel=0.88)
    pn = s.part('piano', **rack('piano', level=-24, pan=0.3))
    pn.comp(4, 8, "x..x..x...x.x...", n=4, lo=60, hi=79, vel=0.66, rootless=False, gate=0.7)
    pn.comp(20, 7, "x..x..x...x.x...", n=4, lo=60, hi=79, vel=0.75, rootless=False, gate=0.7)
    hp = s.part('harp', **rack('harp', level=-25))
    hp.arp(12, 7, [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 2, 3], step=1, n=4, lo=55, hi=72, vel=0.55)
    hp.play(19, "{" + "A3.2/3 D4 E4 G4 A4 D5 E5 G5 A5 D6 E6 G6 A6.8" + "}", vel=0.6)
    hp.play(3, "r.8 {A3.2/3 C#4 E4 G4 A4 C#5 E5 G5 A5 C#6 E6 G6}", vel=0.6)
    gl = s.part('glock', **rack('glock', level=-27.5))
    gl.play(20, "F#6.4 r.12 | F#6.4 r.12 | F#6.4 r.12 | A6.4 r.12 | B6.4 r.12 | D6.4 r.12 | A6.4 r.4 B6.4 r.4 | r.8 C#6.2 A5.1 A5.1 A5.4", vel=0.7)
    tp = s.part('timpani', **rack('timpani', level=-22.5))
    tp.play(0, "D3.2 D3.2 D3.4% D3.4! r.4 | C3.2 C3.2 C3.4% C3.4! r.4 | B2.4 r.4 B2.4 D3.4 | A2.8% A2.4! A2.2 A2.2", vel=0.8)
    tp.play(19, "A2.14% r.2 | D3.4! r.12", vel=0.75)
    tp.play(27, "E3.4 r.4 A2.2 A2.1 A2.1 A2.4!", vel=0.8)

    d = s.drums('kit', kit='M:16', voices={'k': ['sf', 'thump'], 's': ['sf', ('snare', {'gain': 0.4})]}, levels=dict(k=-20, s=-20, h=-30, cy=-28, t=-23))
    march = dict(k="X.X.X...X.......", s="....d.x.X.x.xxxx", cr="X.......X.......")
    d.grid(0, 3, march)
    d.grid(3, 1, k="X.......X.......", s="........xxxxxxXX", cr="X...............")
    show = dict(k="X...x...X...x...", s="....X..g....X.g.", h="x.x.x.x.x.x.x.x.", o="..x...x...x...x.", tamb="x.xxx.xxx.xxx.xx")
    d.grid(4, 8, {k: v for k, v in show.items() if k != 'h'})
    d.grid(4, 8, h="x.g.x.g.x.g.x.g.")
    d.grid(12, 7, k="X.....x.X.......", rim="....x.......x...", ride="x.x.x.xox.x.x.xo")
    d.grid(19, 1, k="X.......X.......", s="ggggooooxxxxXXXX", cr2="................")
    d.grid(20, 8, {k: v for k, v in show.items() if k != 'h'}, vel=1.0)
    d.grid(20, 8, h="x.g.x.g.x.g.x.g.")
    for b in (4, 8, 12, 20, 24):
        d.grid(b, 1, cr="X...............")
    d.fill(11, dict(k="X...x...X...X...", s="....X..gX.xxt...".replace('t', '.'), t1=".............x..", t3="..............x.", t5="...............X"), keep=('tamb',))
    d.fill(27, dict(k="X...x...X.xxX...", s="....X..gX.xxX...", cr="........X...X..."))
    s.master = dict(space='hall', wet=-2)
    return s
