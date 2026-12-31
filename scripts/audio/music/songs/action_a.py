"""Action A: brass riff against a breakbeat in D minor; the chorus opens up over B flat, the break belongs to the organ."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('action_a', 140, 32, swing16=0.53)
    verse = 'Dm7 | Dm7 | Gm7 | Gm7 | Dm7 | Dm7 | Bb9 | A7#9 | '
    s.chords(0, verse + verse.rstrip(' |'))
    s.chords(16, 'Bbmaj7 | C | Dm | F | Bb | C | A7 | A7')
    s.chords(24, 'Dm7 | G9 | Dm7 | G9 | Gm7 | Bb9 | Em7b5 | A7#9')

    r0 = "D5.2' r.1 D5.1 F5.1 r.1 G5.1 G#5.1 A5.2' r.1 C6.2 A5.1 G5.1 F5.1 |"
    r1 = "D5.2' r.2 r.8 A4.1 C5.1 D5.1 F5.1 |"
    g0 = "G5.2' r.1 G5.1 Bb5.1 r.1 C6.1 C#6.1 D6.2' r.1 F6.2 D6.1 C6.1 Bb5.1 |"
    riff = r0 + r1 + g0 + "G5.2' r.6 D5.1 F5.1 G5.1 Bb5.1 A5.2 G5.2 |" + r0 + "D5.2' r.2 F5.3! F5.3! D5.2 F5.1 G5.1 r.2 | Ab5.3! Ab5.3! F5.2 Ab5.3! Bb5.3! Ab5.2 | "
    br = s.part('brass', **rack('trumpet', level=-18.5, pan=0, fall=9))
    br.play(0, riff + "G5.3! G5.3! E5.2 C#5.1 E5.1 G5.1 A5.1 C6.2 A5.2", vel=0.88)
    br.play(8, riff + "C6.3!\\ r.3 G5.2 C6.1 A5.1 G5.1 E5.1 C#6.4!", vel=0.92)
    low = s.part('bones', **rack('brass', level=-21.5, pan=0.25))
    low.harmonise(br, (0, 16), min_gap=5, max_gap=12)
    bari = s.part('bari', **rack('bari', level=-23, pan=-0.3))
    bari.play(8, (r0 + r1 + g0 + "G5.2' r.6 D5.1 F5.1 G5.1 Bb5.1 A5.2 G5.2 |" + r0), vel=0.85, transpose=-24)

    tune = """
      D5.6 F5.2 A5.6 F5.2 | G5.6 E5.2 C6.6 G5.2 | A5.6 D5.2 F5.4 D5.2 E5.2 | C6.8 A5.4 C6.4 |
      D6.6 C6.2 Bb5.4 F5.4 | E6.6 D6.2 C6.4 G5.4 | C#6.6 E6.2 A5.4 G5.4 | A5.2' A5.2' G5.2' G5.2' E5.1 F5.1 G5.1 A5.1 C#6.4!"""
    br.play(16, tune, vel=0.88)
    st = s.part('strings', **rack('strings_hi', level=-21))
    st.play(16, tune, vel=0.75)
    st.play(8, "D5.16 | C5.16 | D5.16 | F5.16 | D5.16 | A5.16 | Ab5.8 D6.8 | C#6.8 E6.8", vel=0.5)
    ch = s.part('horn', **rack('horn', level=-23))
    ch.play(16, "D4.8 F4.8 | E4.8 G4.8 | F4.8 A4.8 | A4.8 F4.8 | F4.8 Bb4.8 | G4.8 C5.8 | E4.8 G4.8 | C#4.4 E4.4 G4.4 A4.4", vel=0.75)

    org = s.part('organ', **rack('rock_organ', level=-20))
    lick = "r.2 [D5 F5].2' r.2 [D5 F5].2' r.1 [C5 E5].1 [D5 F5].2' r.4 |"
    lickg = "r.2 [D5 F5].2' r.2 [D5 F5].2' r.1 [F5 A5].1 [D5 F5].2' r.2 [B4 D5].2' |"
    org.play(24, lick + lickg + lick + "r.2 [D5 F5].2' r.2 [D5 F5].2' r.1 F5.1g D5.1 B4.1 G4.1 B4.1 D5.1 F5.1 |", vel=0.85)
    org.play(28, "[Bb4 D5 F5].3' [Bb4 D5 F5].3' [Bb4 D5 F5].2' r.8 | [Ab4 D5 F5].3' [Ab4 D5 F5].3' [Ab4 D5 F5].2' r.8 | [Bb4 D5 G5].6 [Bb4 D5 G5].2' [Bb4 D5 E5].8 | [G4 C#5 E5].12 r.4", vel=0.85)
    org.comp(0, 16, "..g.x..x..g.x...", n=3, lo=60, hi=76, vel=0.5)
    br.play(28, "r.8 D5.1 F5.1 G5.1 A5.1 Bb5.2' G5.2' | r.8 F5.1 Ab5.1 Bb5.1 C6.1 D6.2' Bb5.2' | E5.2' G5.2' Bb5.2' D6.2' E6.8\\ | A5.1! A5.1! r.2 A5.1! A5.1! r.2 C#6.2! E6.2! G6.4!\\", vel=0.88)
    low.harmonise(br, (16, 32), min_gap=3, max_gap=9)

    bass = s.part('bass', **rack('picked', level=-18.5))
    b0 = "1.2 r.1 1.1 3.1 r.1 4.1 #4.1 5.2' r.1 7.2 5.1 4.1 3.1 |"
    b1 = "1.2 8.1' r.1 7.2 5.2 r.2 5.1 7.1 1.2 <.2 |"
    v = b0 + b1 + b0 + b1 + b0 + b1 + "1.3 1.3 5.2 1.3 1.3 <.2 | 1.3 1.3 5.2 1.3 7.3 <.2 |"
    bass.play(0, v + v, vel=0.88)
    bass.play(16, ("1.2 1.2' 1.1 1.1 8.2 1.2 1.2' 5.1 7.1 <.2 |") * 6 + "1.2 1.2' 1.1 1.1 8.2 1.2 1.2' 5.1 7.1 <.2 | 1.2' 1.2' 1.2' 1.2' 1.1 1.1 3.1 3.1 5.4", vel=0.86)
    bass.play(24, ("1.3 1.1 r.2 8.1' 7.1 r.2 5.1 7.1 8.2 <.2 |") * 4 + "1.3' 1.3' 1.2' r.8 | 1.3' 1.3' 1.2' r.8 | 1.6 1.2 5.4 1.4 | 1.1 1.1 r.2 1.1 1.1 r.2 1.2 1.2 <.4", vel=0.88)
    sub = s.part('synth_bass', **rack('syn_bass', level=-23, opts=dict(cut=500, env=1500, d=0.12)))
    sub.double(bass, 0, (0, 24))
    gt = s.part('guitar', **rack('crunch', level=-25))
    gt.comp(0, 16, "..x...x...x...xx", n=3, lo=57, hi=74, vel=0.7, gate=0.45)
    gt.comp(16, 8, "x--x--x-x--x--x-", n=3, lo=52, hi=69, vel=0.8, rootless=False)

    d = s.drums('kit', kit='M:16', voices={'k': ['sf', ('thump', {'gain': 0.9})], 's': ['sf', ('snare', {'gain': 0.5, 'dec': 0.12})]}, levels=dict(k=-19.5, s=-19, h=-29, cy=-29, t=-23), human=(3, 0.08))
    brk = dict(k="X.X.......XX.... X.X.......X.....", s="....X..g.g..X..g ....X..g.g...gX.", h="x.x.x.x.x.x.x.x.", o="................ ..............x.")
    d.grid(0, 16, brk)
    d.grid(16, 8, k="X.....X.X.X.....", s="....X..g....X..g", ride="X.x.X.x.X.x.X.x.", o="..............o.")
    d.grid(24, 4, k="X.X.......XX.... X..X......X..X..", s="....X..g.g..X..g ....X..g.g..X.gg", h="xgxgxgxgxgxgxgxg")
    d.grid(28, 2, k="X..X..X...x...x.", s="....g..g....X...", t3="........xx......", h="..........x.x.x.")
    d.grid(30, 1, k="X.......X.......", s="....X.......X.xx", h="x.x.x.x.x.x.x.x.")
    d.grid(31, 1, k="XX..XX..X.X.X...", s="XX..XX..X.X.XXXX")
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr'), (24, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    d.fill(7, dict(k="X..X..X.X..X..X.", s="..g...g.X.xxX.XX"))
    d.fill(15, dict(k="X..X....X.......", s="....X.X.........", t1="........xx......", t3="..........xx....", t5="............XX..", o="..............X."))
    d.fill(23, dict(k="X.X.X.X.X.......", s="X.X.X.X.XXXXXXXX"))
    p = s.drums('perc', levels=dict(pc=-28, h=-31))
    p.grid(0, 32, cg1="..x..x....x..x..", cg2="x..g..x.x..g..x.", tamb="....x.......x...")
    s.master = dict(space='plate', wet=-3)
    return s
