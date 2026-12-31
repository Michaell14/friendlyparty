"""Epic: boss battle in C minor. String ostinato in 3-3-2, horns and choir over it, taikos, organ and a wall of guitar in the last third."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('epic', 150, 32)
    s.chords(0, 'Cm | Cm | Ab | G7 | Cm | Cm | Fm | G7')
    s.chords(8, 'Cm | Bb/D | Eb | F/A | Ab | Fm | Ddim | G7')
    s.chords(16, 'Ab | Bb | Cm | Eb | Ab | Bb | G7sus4 | G7b9')
    s.chords(24, 'Cm | Abmaj7 | Fm | Dbmaj7 | Cm | Ab | Ddim G7 | Cm5'.replace('Cm5', 'C5'))

    o = lambda a, b, c: f"{a}.1! {b}.1 {b}.1 {a}.1! {b}.1 {b}.1 {a}.1! {c}.1 {a}.1! {b}.1 {b}.1 {a}.1! {b}.1 {c}.1 {b}.1! {c}.1 |"
    st = s.part('ostinato', **rack('spiccato', level=-20))
    st.play(0, o('C5', 'G4', 'Eb4') + o('D5', 'G4', 'Eb4') + o('Eb5', 'C5', 'Ab4') + o('D5', 'B4', 'G4') + o('C5', 'G4', 'Eb4') + o('D5', 'G4', 'Eb4') + o('C5', 'Ab4', 'F4') + o('B4', 'G4', 'F4'), vel=0.72)
    st.play(8, o('C5', 'G4', 'Eb4') + o('D5', 'Bb4', 'F4') + o('Eb5', 'Bb4', 'G4') + o('F5', 'C5', 'A4') + o('Eb5', 'C5', 'Ab4') + o('F5', 'C5', 'Ab4') + o('F5', 'D5', 'Ab4') + o('F5', 'D5', 'B4'), vel=0.75)
    st.play(16, o('Eb5', 'C5', 'Ab4') + o('F5', 'D5', 'Bb4') + o('G5', 'Eb5', 'C5') + o('G5', 'Eb5', 'Bb4') + o('Ab5', 'Eb5', 'C5') + o('F5', 'D5', 'Bb4') + o('G5', 'D5', 'C5') + o('Ab5', 'F5', 'B4'), vel=0.72)
    st.play(24, o('C5', 'G4', 'Eb4') + o('C5', 'G4', 'Eb4') + o('C5', 'Ab4', 'F4') + o('C5', 'Ab4', 'F4') + o('C5', 'G4', 'Eb4') + o('Eb5', 'C5', 'Ab4') + "D5.1! Ab4.1 F4.1 D5.1! Ab4.1 F4.1 D5.1! F4.1 D5.1! B4.1 G4.1 F5.1! D5.1 B4.1 G4.1! B4.1 | C5.2'! G5.2'! F5.4 C6.6 r.2", vel=0.8)
    cb = s.part('celli', **rack('celli', level=-20.5, gate=0.5, gens={'start': 2400, 'attack': -8000, 'release': -1500}))
    low = "1.3! 1.3! 1.2! 1.3! 1.3! 1.2! |"
    cb.cfg['lo'] = 43
    cb.play(0, low * 31 + "C3.2'! G3.2'! F3.4 C3.6 r.2", vel=0.8)

    hn = s.part('horns', **rack('horn', inst=['M:0:60', ('M:0:57', 0.7)], level=-18, pan=-0.05))
    hn.play(8, "G4.6 Eb4.2 C4.8 | Bb4.6 F4.2 D4.8 | G4.4 Bb4.4 Eb5.8 | F5.6 Eb5.2 C5.8 | Eb5.6 C5.2 Ab4.8 | C5.6 Ab4.2 F4.8 | Ab4.4 D5.4 F5.8 | D5.4 B4.4 G4.8", vel=0.85)
    tp = s.part('trumpets', **rack('trumpet', level=-18.5, pan=0.1))
    main = "Ab4.4 C5.4 Eb5.6 F5.2 | F5.6 D5.2 Bb4.8 | G5.6 F5.2 Eb5.4 C5.4 | Bb5.6 G5.2 Eb5.8 | C5.4 Eb5.4 Ab5.6 Bb5.2 | Bb5.6 F5.2 D5.8 | C6.8 G5.4 D5.4 | B5.8 Ab5.4 F5.4"
    tp.play(16, main, vel=0.88)
    hn.play(16, "Eb4.8 C4.8 | D4.8 F4.8 | Eb4.8 G4.8 | G4.8 Bb4.8 | Ab4.8 C5.8 | Bb4.8 F4.8 | G4.8 G4.8 | G4.8 B4.8", vel=0.75)
    fin = "G5.6 Eb5.2 C5.4 G5.4 | G5.6 Eb5.2 C5.8 | Ab5.6 F5.2 C5.4 Ab5.4 | Ab5.6 F5.2 Db5.8 | G5.4 C6.4 Eb6.6 D6.2 | C6.6 Bb5.2 Ab5.4 C6.4 | D6.4 Ab5.4 B5.4 D6.4 | C5.2'! G5.2'! F5.4 C6.6v r.2"
    tp.play(24, fin, vel=0.95)
    vl = s.part('violins', **rack('strings_hi', level=-20.5))
    vl.play(16, main, vel=0.75, transpose=0)
    vl.play(24, fin, vel=0.88)
    hn.play(24, "Eb4.8 G4.8 | Eb4.8 G4.8 | F4.8 Ab4.8 | F4.8 Ab4.8 | G4.8 C5.8 | Ab4.8 Eb4.8 | F4.8 G4.8 | C4.2'! G4.2'! F4.4 C4.6 r.2", vel=0.85)
    ch = s.part('choir', **rack('choir', level=-20.5))
    ch.play(4, "[C4 Eb4 G4].12 r.4 | [Eb4 G4 D5].12 r.4 | [C4 F4 Ab4].12 r.4 | [D4 F4 G4 B4].12 r.4", vel=0.75)
    ch.pad(8, 23, n=4, lo=55, hi=75, vel=0.75)
    ch.play(31, "[C4 G4 C5].2'! [C4 G4 C5].2'! [C4 F4 C5].4 [C4 G4 C5].6 r.2", vel=0.95)
    og = s.part('organ', **rack('church', level=-24))
    og.pad(16, 15, n=4, lo=48, hi=67, vel=0.7, rootless=False)
    gt = s.part('guitar', **rack('crunch', level=-21.5, pan=0.5))
    g2 = s.part('guitar2', **rack('crunch', inst='F:0:30', level=-23, pan=-0.5, fx=[('hp', 90), ('amp', 8, 4000, 95)]))
    for g in (gt, g2):
        g.comp(8, 8, "x..x..x.x..x..x.", n=2, lo=43, hi=60, vel=0.7, rootless=False, gate=0.45)
        g.comp(24, 7, "x..x..x-x..x..x-", n=2, lo=43, hi=60, vel=0.9, rootless=False, gate=0.6)
        g.play(31, "[C3 G3].2'! [C3 G3].2'! [F3 C4].4 [C3 G3].6 r.2", vel=0.95)

    bass = s.part('bass', **rack('picked', level=-18.5, lo=31))
    bass.play(0, "1.3 1.3 1.2 1.3 1.3 1.2 |" * 8, vel=0.85)
    bass.play(8, "1.3 1.1' 1.2 1.2 1.3 1.1' 5.2 <.2 |" * 8, vel=0.88)
    bass.play(16, "1.2 1.2 1.2 1.2 1.2 1.2 1.2 <.2 |" * 8, vel=0.88)
    bass.play(24, "1.3 1.1' 1.2 1.2 1.3 1.1' 5.2 <.2 |" * 7 + "1.2'! 5.2'! 4.4 1.6 r.2", vel=0.95)
    tm = s.part('timpani', **rack('timpani', level=-21))
    tm.play(0, "C3.4! r.12 | r.12 G2.2 G2.2 | Ab2.4 r.12 | G2.4 r.4 G2.2 G2.2 G2.4! | C3.4! r.12 | r.12 C3.2 C3.2 | F2.4 r.12 | G2.16%", vel=0.85)
    tm.play(8, "C3.4! r.12 | r.48 | Ab2.4 r.12 | r.32 | G2.16% | Ab2.4! r.12 | r.80 | G2.16% | G2.16% | C3.4! r.12", vel=0.85)
    tm.play(31, "C3.2! G2.2! F2.4! C3.4! r.4", vel=0.95)

    k = s.drums('taiko', kit='M:48', voices={'t5': [('tom', {'f0': 72}), 'sf'], 't6': [('tom', {'f0': 56}), 'sf']}, levels=dict(t=-19, s=-24, cy=-29), rev=dict(t=-12, s=-14), pans={'t5': -0.25, 't6': 0.2})
    k.grid(0, 31, t6="X..x..x.X.......", t5="..........x.xxx.")
    k.grid(4, 27, t6="X..x..x.X..x..x.", t5="..o..o..o..o.xox")
    k.grid(8, 8, s="....x..g....x.gg")
    d = s.drums('kit', kit='M:16', voices={'k': ['sf', 'thump'], 's': ['sf', ('snare', {'gain': 0.5, 'dec': 0.18})]}, levels=dict(k=-20, s=-19.5, h=-31, cy=-27.5), rev=dict(s=-12))
    d.grid(8, 8, k="X..x..x.X..x....")
    d.grid(16, 8, k="X.....x.X.x.....", s="....X.......X...", ride="x.x.x.x.x.x.x.x.")
    d.grid(24, 7, k="X.xx..xxX.xx..xx", s="....X.......X..g", h="x.x.x.x.x.x.x.x.")
    d.fill(23, dict(k="X...X...X.X.X.X.", s="x.x.x.x.xxxxXXXX"))
    d.fill(30, dict(k="X.xx..xxX.X.X.X.", s="....X...X.X.XXXX"))
    d.grid(31, 1, k="X.X.X...X.......", s="X.X.X...X.......", cr="X...X...X.......")
    k.fill(31, dict(t6="X.X.X...X.......", t5="............xxxx"))
    for b, c in ((0, 'cr'), (4, 'cr2'), (8, 'cr'), (12, 'cr2'), (16, 'cr'), (20, 'cr2'), (24, 'cr'), (28, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    s.master = dict(space='big', wet=-5)
    return s
