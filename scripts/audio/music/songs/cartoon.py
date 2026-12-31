"""Cartoon: slapstick chase in C. Xylophone runs, oom-pah tuba, muted trumpet doing impressions, slide whistle, choked cymbals."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('cartoon', 144, 32)
    s.chords(0, 'C | C#dim7 | Dm7 | G7 | C | A7 | D7 G7 | C G7')
    s.chords(8, 'C | C#dim7 | Dm7 | G7 | C | A7 | D7 G7 | C5')
    s.chords(16, 'F | F#dim7 | C/G | A7 | D7 | D7 | G7 | G7')
    s.chords(24, 'C | E7 | F | F#dim7 | C/G A7 | D7 G7 | C5 | G7')

    a = """G5.1 A5.1 G5.1 F#5.1 G5.2' C6.2' E6.2' C6.2' G5.2' r.2 | Bb5.1 C#6.1 Bb5.1 A5.1 Bb5.2' G5.2' E5.2' G5.2' C#5.2' r.2 |
      A5.1 B5.1 A5.1 G#5.1 A5.2' D6.2' F6.2' D6.2' A5.2' r.2 | G5.2' G#5.1 A5.1 A#5.1 B5.1 C6.1 C#6.1 D6.2' B5.2' G5.2' r.2 |
      G5.1 A5.1 G5.1 F#5.1 G5.2' C6.2' E6.2' C6.2' G5.2' r.2 | C#6.1 D6.1 C#6.1 C6.1 C#6.2' A5.2' G5.2' E5.2' C#5.2' r.2 |"""
    xy = s.part('xylo', **rack('xylo', level=-18.5, pan=-0.1))
    xy.play(0, a + "D5.1 F#5.1 A5.1 C6.1 A5.2' F#5.2' D5.1 F5.1 G5.1 B5.1 D6.2' B5.2' | C6.2' G5.2' E5.2' C5.2' D5.2' G5.2' B5.2' r.2", vel=0.85)
    xy.play(8, a + "D5.1 F#5.1 A5.1 C6.1 A5.2' F#5.2' D5.1 F5.1 G5.1 B5.1 D6.2' B5.2' | C5.2' G5.2' F5.4 C6.2' r.2 C6.1' C6.1' r.2", vel=0.88)
    pc = s.part('piccolo', **rack('piccolo', level=-21.5))
    pc.play(8, a + "r.8 r.4 D6.2' B5.2' | C5.2' G5.2' F5.4 C6.2' r.2 C6.1' C6.1' r.2", vel=0.7)
    mt = s.part('muted', **rack('muted', level=-18.5, pan=0.1, fx=[('hp', 260), ('wah', 600, 2100, 2.2, {'attack': 0.05, 'release': 0.2, 'mix': 0.7}), ('hs', 6000, -4)]))
    mt.play(16, """A4.3^ C5.1 F5.4 A5.4\\ r.4 | A4.3^ C5.1 F#5.4 A5.4\\ r.4 | G4.3^ C5.1 E5.4 G5.4\\ r.4 | A4.2' C#5.2' E5.2' G5.2' A5.4\\ r.4 |
      F#5.4^ D5.2 F#5.2 A5.4 F#5.4 | C5.4^ A4.2 C5.2 D5.4 r.4 | B4.2' D5.2' F5.2' G5.2' G#5.4^ A5.4^ | B5.8v\\ r.8""", vel=0.88)
    xy.play(16, "r.12 C6.1 A5.1 F5.1 A5.1 | r.12 C6.1 A5.1 F#5.1 A5.1 | r.12 C6.1 G5.1 E5.1 G5.1 | r.12 C#6.1 A5.1 G5.1 E5.1 | r.16 | r.12 D5.1 F#5.1 A5.1 C6.1 | r.16 | r.8 G5.1 G#5.1 A5.1 A#5.1 B5.1 C6.1 C#6.1 D6.1", vel=0.72)
    both = """E6.2' E6.2' G5.2' C6.2' E6.4 C6.4 | E6.2' E6.2' B5.2' D6.2' G#5.4 B5.4 | F6.2' F6.2' A5.2' C6.2' F6.4 C6.4 | F#6.2' F#6.2' A5.2' C6.2' Eb6.4 C6.4 |
      G6.2' E6.2' C6.2' G5.2' A5.2' C#6.2' E6.2' G6.2' | F#6.2' D6.2' C6.2' A5.2' G5.2' B5.2' D6.2' F6.2' | C5.2' G5.2' F5.4 C6.2' r.6 | r.4 G5.1 A5.1 B5.1 C6.1 D6.2' B5.2' G5.2' r.2"""
    xy.play(24, both, vel=0.88)
    pc.play(24, both, vel=0.7)
    cl = s.part('clarinet', **rack('clarinet', level=-21, pan=0.25))
    cl.harmonise(xy, (24, 30), min_gap=3, max_gap=9, vel=0.9)
    cl.play(0, "r.12 E5.2' C5.2' | r.12 G5.2' E5.2' | r.12 F5.2' D5.2' | r.16 | r.12 E5.2' C5.2' | r.12 G5.2' E5.2' | r.32", vel=0.65)
    bn = s.part('bassoon', **rack('bassoon', level=-21, pan=0.3))
    bn.play(8, "E4.2' G4.2' C4.2' G3.2' E4.2' G4.2' C4.2' r.2 | E4.2' G4.2' C#4.2' Bb3.2' E4.2' G4.2' C#4.2' r.2 | F4.2' A4.2' D4.2' A3.2' F4.2' A4.2' D4.2' r.2 | F4.2' G4.2' D4.2' B3.2' F4.2' G4.2' D4.2' r.2 | E4.2' G4.2' C4.2' G3.2' E4.2' G4.2' C4.2' r.2 | E4.2' G4.2' C#4.2' A3.2' E4.2' G4.2' C#4.2' r.2", vel=0.7)
    sl = s.part('slide_whistle', line=dict(osc='whistle', glide=0.32, attack=0.03, release=0.05, vibrato=(7, 30, 0.15)), level=-23, rev=-14, pan=-0.3, gate=1.0, human=(3, 0.04), fx=[('hp', 350), ('hs', 6000, -5)])
    sl.play(7, "r.8 G5.2~ G6.4 r.2", vel=0.8)
    sl.play(17, "r.8 r.2 A6.2~ F#5.3 r.1 | r.16 | r.10 E5.2~ E6.3 r.1", vel=0.7)
    sl.play(23, "r.4 D6.2~ G5.2 r.8", vel=0.8)

    tb = s.part('bass', **rack('tuba', level=-18.5))
    oom = "1.2' r.2 _5.2' r.2 1.2' r.2 _5.2' r.2 |"
    tb.play(0, oom * 6 + "1.2' r.2 _5.2' r.2 1.2' r.2 _5.2' r.2 | 1.2' r.2 _5.2' r.2 1.2' r.2 3.2' <.2'", vel=0.88)
    tb.play(8, oom * 6 + "1.2' r.2 _5.2' r.2 1.2' r.2 _5.2' r.2 | 1.2' _5.2' 4.4 1.2' r.2 1.1' 1.1' r.2", vel=0.9)
    tb.play(16, oom * 6 + "1.2' r.2 3.2' r.2 5.2' r.2 3.2' r.2 | 1.8! r.8", vel=0.88)
    tb.play(24, oom * 6 + "1.2' _5.2' 4.4 1.2' r.6 | 1.2' r.2 3.2' r.2 5.2' r.6", vel=0.92)
    pn = s.part('piano', **rack('honky', level=-22.5, pan=-0.35))
    pn.comp(0, 15, "..x...x...x...x.", n=3, lo=58, hi=74, vel=0.72, rootless=False, gate=0.5)
    pn.comp(16, 7, "..x...x...x...x.", n=3, lo=58, hi=76, vel=0.72, rootless=False, gate=0.5)
    pn.comp(24, 6, "..x...x...x...x.", n=4, lo=58, hi=79, vel=0.78, rootless=False, gate=0.5)
    pz = s.part('pizz', **rack('pizz', level=-24.5))
    pz.comp(0, 15, "..x...x...x...x.", n=3, lo=60, hi=77, vel=0.6, rootless=False)
    pz.play(23, "[B4 D5 F5].2'! r.14", vel=0.9)
    tr = s.part('trombone', **rack('trombone', level=-21.5, fall=10))
    tr.play(15, "r.8 C4.2' r.2 C4.1' C4.1' r.2", vel=0.8)
    tr.play(20, "r.8 C4.8\\ | r.16 | r.16 | F4.8v\\ r.8 | r.12 C4.4^\\ | r.12 D4.4^\\ | r.12 F4.4^\\ | r.12 F#4.4^\\", vel=0.8)

    d = s.drums('kit', kit='M:0', levels=dict(k=-23, s=-22.5, h=-32, cy=-31, ck=-26, pc=-24.5), rev=dict(s=-16))
    d.grid(0, 32, k="x.......x.......", s="....x.......x...", h="..x...x...x...x.")
    d.grid(8, 8, s="..o.x.o...o.x.oo")
    d.grid(24, 6, s="..o.x.o...o.x.oo")
    for b in (0, 8, 16, 24):
        d.grid(b, 1, chk="X...............")
    d.fill(7, dict(k="x.......x.......", s="....x...x.x.X...", chk="............X..."))
    d.fill(15, dict(k="x...x...x...x...", s="x.x.x...x...xx..", chk="........X...X..."))
    d.fill(23, dict(k="X...............", s="X.......ggooxxXX", chk="X..............."))
    d.fill(30, dict(k="x...x...x.......", s="x.x.x...x.......", chk="........X......."))
    d.fill(31, dict(k="x...............", s="....x.x.x.x.x..."))
    w = s.drums('toys', levels=dict(pc=-23.5))
    w.grid(0, 7, wb1="x.x.....x.x.....", wb2="....x.x.....x.x.")
    w.grid(8, 7, wb1="x.x.....x.x.....", wb2="....x.x.....x.x.")
    w.grid(16, 7, wb1="x...x...x...x...", cow="..............x.")
    w.grid(24, 6, wb1="x.x...x.x.x...x.", wb2="....x.......x...", cow="....x.......x...")
    w.grid(20, 1, vibra="........x.......")
    s.master = dict(space='room', wet=1)
    return s
