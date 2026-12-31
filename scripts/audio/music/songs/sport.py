"""Sport: stadium rock in G. Stomps, claps and a riff; ballpark organ; a brass anthem the crowd can sing."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('sport', 132, 28)
    s.chords(0, 'G5 | G5 | C5 | G5 | G5 | G5 | F5 C5 | D5')
    s.chords(8, 'G | D/F# | Em7 | C | G/B | C | Am7 | Dsus4 D')
    s.chords(16, 'Em7 | C | Am7 | D7')
    s.chords(20, 'G | D/F# | Em7 | C | G/B | C | Am7 D | G5')

    g0 = "[G3 D4].2' r.1 [G3 D4].1 [Bb3 F4].2 [G3 D4].2' r.2 [C4 G4].2 [Bb3 F4].2 [G3 D4].2 |"
    g1 = "[G3 D4].2' r.1 [G3 D4].1 [Bb3 F4].2 [C4 G4].6 r.4 |"
    riff = g0 + g1 + "[C4 G4].2' r.1 [C4 G4].1 [Eb4 Bb4].2 [C4 G4].2' r.2 [F4 C5].2 [Eb4 Bb4].2 [C4 G4].2 |" + g1 + g0 + g1 + "[F3 C4].4 [F3 C4].2 [F3 C4].2 [C4 G4].4 [C4 G4].2 [C4 G4].2 | [D4 A4].4! [D4 A4].4! [D4 A4].2 [D4 A4].2 [D4 A4].4!"
    gl = s.part('guitar', **rack('crunch', level=-20.5, pan=-0.5))
    gl.play(0, riff, vel=0.9, transpose=-12)
    gr = s.part('guitar2', **rack('crunch', inst='F:0:29', level=-22, pan=0.5, fx=[('hp', 90), ('amp', 10, 4200, 95)]))
    gr.play(0, riff, vel=0.85, transpose=-12)
    for g, lv in ((gl, 0.8), (gr, 0.8)):
        g.comp(8, 8, "X-------x---x-x-", n=3, lo=43, hi=62, vel=lv, rootless=False)
        g.comp(20, 7, "X-------x---x-x-", n=3, lo=43, hi=62, vel=lv, rootless=False)
        g.play(27, "[G2 D3 G3].2' [G2 D3 G3].2' [G2 D3 G3].4 [G2 D3 G3].6 r.2", vel=0.9)
        g.comp(16, 3, "X...............", n=3, lo=43, hi=62, vel=lv, rootless=False)
        g.comp(19, 1, "X-------X---X---", n=3, lo=43, hi=62, vel=lv, rootless=False)

    org = s.part('organ', **rack('organ', level=-19.5, pan=0.2))
    org.play(1, "r.8 r.2 G5.1 B5.1 D6.2' B5.2' | r.16 | r.6 D5.2 G5.2 B5.2 D6.4 | r.16 | r.6 D5.2 G5.2 B5.2 D6.2' G6.2' | [A5 C6].4 [A5 C6].2' [A5 C6].2' [G5 C6].4 [G5 E6].4 | [F#5 A5 D6].4 [F#5 A5 D6].4 [F#5 A5 D6].8", vel=0.85)
    org.play(16, "E5.2' G5.2' B5.2' G5.2' D6.4 B5.4 | E5.2' G5.2' C6.2' G5.2' E6.4 C6.4 | A5.2' C6.2' E6.2' C6.2' G6.4 E6.4 | F#5.2 A5.2 C6.2 D6.2 F#6.8%", vel=0.9)
    org.comp(8, 8, "x-------x-------", n=4, lo=60, hi=76, vel=0.45, rootless=False)
    org.comp(20, 7, "x-------x-------", n=4, lo=60, hi=79, vel=0.55, rootless=False)

    an = "D5.4 G5.6 A5.2 B5.4 | A5.6 F#5.2 D5.8v | E5.4 G5.6 A5.2 B5.4 | G5.6 E5.2 C5.4 D5.2 E5.2 | D5.4 G5.6 B5.2 D6.4 | C6.6 G5.2 E5.8v |"
    tp = s.part('trumpet', **rack('trumpet', level=-18.5, pan=0))
    tp.play(8, an + "C6.4 B5.2 A5.2 G5.4 E5.4 | G5.6 A5.2 F#5.8v", vel=0.85)
    tp.play(20, an + "C6.4 B5.2 A5.2 F#5.4 A5.4 | G5.2' D6.2' C6.4 G6.6v r.2", vel=0.95)
    hn = s.part('horns', **rack('horn', level=-21, pan=0.2))
    hn.harmonise(tp, (8, 16), min_gap=3, max_gap=9)
    hn.harmonise(tp, (20, 27), min_gap=3, max_gap=9)
    hn.play(27, "G4.2' D5.2' C5.4 G5.6 r.2", vel=0.85)
    tb = s.part('trombone', **rack('trombone', level=-22))
    tb.play(20, "B3.8 D4.8 | A3.8 F#4.8 | G3.8 B3.8 | C4.8 G4.8 | B3.8 D4.8 | C4.8 E4.8 | A3.8 A3.8 | G3.2' D4.2' C4.4 G4.6 r.2", vel=0.8)
    cw = s.part('crowd', **rack('choir', inst=['M:0:52', ('M:0:53', 0.8)], level=-21.5))
    hey = "[G4 B4 D5].2'! "
    cw.play(0, f"r.16 | r.12 {hey} r.2 | r.16 | r.12 {hey} r.2 | r.16 | r.12 {hey} r.2 | r.8 [G4 C5 E5].8 | [F#4 A4 D5].8 r.8", vel=0.95)
    cw.play(16, "[G4 B4 E5].2'! r.14 | [G4 C5 E5].2'! r.14 | [A4 C5 E5].2'! r.14 | [A4 C5 D5].8 [A4 C5 F#5].8", vel=0.95)
    cw.play(20, "[G4 B4 D5].16 | [F#4 A4 D5].16 | [G4 B4 E5].16 | [G4 C5 E5].16 | [G4 B4 D5].16 | [G4 C5 E5].16 | [A4 C5 E5].8 [F#4 A4 D5].8 | [G4 D5].2' [G4 D5].2' [G4 D5].4 [G4 B4 D5].6 r.2", vel=0.8)

    bass = s.part('bass', **rack('picked', level=-18.5))
    b0, b1 = "G1.3 G1.1 Bb1.2 G1.2' r.2 C2.2 Bb1.2 G1.2 |", "G1.3 G1.1 Bb1.2 C2.6 D2.2 F2.2 |"
    bass.play(0, b0 + b1 + "C2.3 C2.1 Eb2.2 C2.2' r.2 F2.2 Eb2.2 C2.2 |" + b1 + b0 + b1 + "F1.4 F1.2 F1.2 C2.4 C2.2 C2.2 | D2.4 D2.4 D2.2 D2.2 D2.4", vel=0.88)
    run = "1.2 1.2 1.2 1.2 1.2 1.2 1.2 <.2 |"
    bass.play(8, run * 7 + "1.2 1.2 1.2 1.2 1.2 1.2 5.2 <.2", vel=0.85)
    bass.play(16, "1.4 r.12 | 1.4 r.12 | 1.4 r.12 | 1.2 1.2 1.2 1.2 3.2 3.2 5.2 <.2", vel=0.9)
    bass.play(20, run * 7 + "1.2' 1.2' 1.4 1.6 r.2", vel=0.9)

    d = s.drums('kit', kit='M:16', voices={'k': ['sf', ('thump', {'gain': 1.0})], 's': ['sf', ('snare', {'gain': 0.5, 'dec': 0.2})], 'clap': ['sf', ('clap', {'gain': 0.9})]}, levels=dict(k=-18.5, s=-19, h=-30, cy=-28.5, t=-22), rev=dict(s=-11, k=-20))
    stomp = dict(k="X..XX.....X.X...", clap="....X.......X..."  , s="....x.......x...")
    d.grid(0, 8, stomp)
    d.grid(4, 4, h="x.x.x.x.x.x.x.x.")
    d.grid(8, 8, k="X.....X.X.X.....", s="....X..g....X.g.", o="x...x...x...x...", clap="....x.......x...", h="..x...x...x...x.")
    d.grid(16, 4, k="X...X...X...X...", clap="X...X...X.X.X...", t5="..........x.x...")
    d.grid(20, 7, k="X.....X.X.X.....", s="....X..g....X.g.", o="x...x...x...x...", clap="....x.......x...", h="..x...x...x...x.")
    d.grid(27, 1, k="X.X.X...X.......", s="X.X.X...X.X.XXXX", cr="X.......X.......")
    for b, c in ((0, 'cr'), (8, 'cr'), (12, 'cr2'), (20, 'cr'), (24, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    d.fill(7, dict(k="X...X...X.X.X...", s="X...X...X.X.xxXX", clap="X...X...X.X.X..."))
    d.fill(15, dict(k="X.....X.X.......", s="....X...X...XXXX", t3="..........xx....", o="x...x..........."))
    d.fill(19, dict(k="X...X...X...X...", s="x.x.x.x.xxxxXXXX", clap="X...X...X...X..."))
    ms = s.drums('marching', kit='M:48', levels=dict(s=-26), rev=dict(s=-14))
    ms.grid(0, 8, s="g.ggo.ggg.ggo.gg")
    s.master = dict(space='hall', wet=-3)
    return s
