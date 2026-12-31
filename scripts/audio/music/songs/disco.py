"""Disco: 120 to the minute on the dot, because a rhythm game dances to it. Octave bass, wah guitar, string runs, brass, a drum break."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('disco', 120, 28)
    a = 'Fm9 | Bb13 | Gm7 | Cm9 | Fm9 | Bb13 | Ebmaj9 | G7#9'
    s.chords(0, a)
    s.chords(8, a)
    s.chords(16, 'Abmaj7 | Bb | Gm7 | Cm7 | Abmaj7 | Bb | Cm7 | C7#9')
    s.chords(24, 'Cm7 | Cm7 | F9 | G7#9')

    run = """r.2 C5.1 Eb5.1 F5.2 G5.2 Ab5.4 G5.2 F5.2 | G5.6 F5.2 D5.8v | r.2 Bb4.1 D5.1 F5.2 G5.2 Bb5.4 A5.2 G5.2 | G5.6 Eb5.2 C5.8v |
      r.2 C5.1 Eb5.1 F5.2 G5.2 Ab5.4 Bb5.2 C6.2 | D6.6 C6.2 Bb5.4 Ab5.4 | G5.2' G5.2' r.2 Bb5.2' D6.4 Bb5.4 | B5.4 D6.2 B5.2 G5.1 A5.1 B5.1 C6.1 D6.2' F6.2'"""
    st = s.part('strings', **rack('strings_hi', level=-18.5, human=(2, 0.05)))
    st.play(0, run, vel=0.8)
    st.play(8, run, vel=0.88)
    s8 = s.part('strings_8va', **rack('strings_hi', level=-23, pan=0.3, human=(2, 0.05)))
    s8.play(8, run, vel=0.75, transpose=-12)
    st.play(16, "[Eb5 G5].16 | [D5 F5].16 | [D5 Bb5].16 | [Eb5 Bb5].16 | [Eb5 C6].16 | [F5 D6].16 | [G5 Eb6].16 | [G5 E6].12 r.4", vel=0.5)
    sx = s.part('alto', **rack('alto', level=-18, human=(4, 0.05), delay=(3, 0.25, -18)))
    sx.play(16, """C6.4^ Bb5.2 G5.2 Eb5.4 G5.4 | D6.4^ C6.2 Bb5.2 F5.4 Bb5.4 | Bb5.4 A5.2 G5.2 D5.4 F5.4 | Eb5.2 F5.2 G5.4 Bb5.4 G5.4 |
      C6.4^ Bb5.2 G5.2 Eb6.4 C6.4 | D6.4 F6.2 D6.2 Bb5.4 D6.4 | C5.2' G5.2' F5.4 C6.8v | r.2 Bb5.2' G5.2' E5.2' r.2 C6.1 C6.1 Eb6.2' C6.2'""", vel=0.82)
    br = s.part('brass', **rack('brass', level=-20.5, human=(2, 0.05)))
    br.play(8, "r.12 [G4 Ab4 C5].2' [G4 Ab4 C5].2' | r.4 [Ab4 D5].2' r.10 | r.12 [F4 Bb4 D5].2' [F4 Bb4 D5].2' | r.4 [G4 Bb4 Eb5].2' r.10 | r.12 [G4 Ab4 C5].2' [G4 Ab4 C5].2' | r.4 [Ab4 D5].2' r.2 [Ab4 D5 G5].8 | [G4 Bb4 D5].2' [G4 Bb4 D5].2' r.12 | [F4 B4 D5].4 r.4 [F4 A#4 D5].2' [F4 A#4 D5].2' [B4 F5].4!", vel=0.85)
    br.play(23, "r.8 r.2 [E5 Bb5].1 [E5 Bb5].1 [Eb5 Bb5].2' [E5 Bb5].2' | [Eb5 G5 C6].2'! r.14 | r.8 r.2 [Eb5 G5].1' [Eb5 G5].1' [Eb5 Bb5].2' r.2 | [Eb5 G5 A5].2'! r.14 | [B4 F5].2' r.2 [B4 F5].2' r.2 [B4 F5].2' [D5 F5].2' [F5 A#5].4!\\", vel=0.85)

    bass = s.part('bass', **rack('slap', level=-18, lo=31, human=(1, 0.04)))
    g = "1.2 8.1' 1.1 7.2' 8.2' 1.2 5.1' 1.1 7.2' <.2 |"
    g2 = "1.2 8.1' 1.1 5.2' 8.2' 1.2 5.1' 1.1 5.2' <.2 |"
    bass.play(0, g * 6 + g2 + g, vel=0.86)
    bass.play(8, g * 6 + g2 + g, vel=0.88)
    bass.play(16, "1.2 8.2' 1.2 8.2' 1.2 8.2' 5.2 <.2 |" * 7 + "1.2 8.1' 1.1 7.2' 8.2' 1.2 5.1' 1.1 7.2' <.2", vel=0.86)
    bass.play(24, "1.2 8.1' 1.1 7.1 8.1 r.1 5.1 7.1 r.1 1.2' 3.1 4.1 #4.1 5.1 |" * 2 + g + "1.2 1.1 1.1 3.2 3.2 5.2 5.2 7.2 <.2", vel=0.92)
    fk = s.part('funk', **rack('funk', level=-24, pan=-0.45, human=(2, 0.07), fx=[('hp', 320), ('wah', 500, 2400, 2.4), ('hs', 6500, -4)]))
    fk.comp(0, 28, "x.gxg.x.gxg.x.gx", n=3, lo=62, hi=78, vel=0.75)
    ep = s.part('rhodes', **rack('rhodes', level=-24, pan=0.35, human=(2, 0.06)))
    ep.comp(0, 16, "x--x--x---x--x--", n=4, lo=56, hi=74, vel=0.62)
    ep.comp(16, 8, "x---------x-----", n=4, lo=56, hi=74, vel=0.6)
    pad = s.part('pad', **rack('syn_pad', level=-27, duck=(5, 3)))
    pad.pad(0, 24, n=4, lo=55, hi=74, vel=0.7)

    s.kick = {'f0': 50, 'dec': 0.22}  # every beat has one: lets the renderer measure the grid on the finished file
    d = s.drums('kit', kit='M:0', voices={'k': [('kick', {'f0': 50, 'dec': 0.22, 'click': 0.5}), ('sf', {'gain': 0.3})], 's': ['sf', ('snare', {'gain': 0.5, 'dec': 0.12})], 'clap': 'clap'},
                levels=dict(k=-17.5, s=-20.5, h=-28, cy=-29, t=-23), human=(0.8, 0.06), rev=dict(k=None))
    d.grid(0, 28, k="X...X...X...X...", s="....X..g....X.g.", clap="....x.......x...", h="x.g.x.g.x.g.x.g.", o="..X...X...X...X.")
    d.grid(8, 8, tamb="x.xxx.xxx.xxx.xx")
    d.grid(16, 8, ride="x...x...x...x...")
    d.grid(24, 4, cow="x.x.x.xx.x.x.x..")
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr'), (24, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    d.fill(7, dict(k="X...X...X...X...", s="....X..gX.xx....", t1="............xx..", t3="..............x.", t5="...............X"), keep=('clap',))
    d.fill(15, dict(k="X...X...X...X...", s="....X.......XXXX", o="..X...X...X....."), keep=('clap', 'tamb'))
    d.fill(23, dict(k="X...X...X...X...", s="....X..xX..xX.XX"), keep=('clap',))
    d.fill(27, dict(k="X...X...X...X...", s="X...X...X.X.XXXX"), keep=('clap', 'cow'))
    p = s.drums('perc', levels=dict(pc=-27), human=(1.5, 0.08))
    p.grid(0, 24, cg1="..x..x....x..x..", cg2="x..g..x.x..g..x.")
    p.grid(24, 4, cg1="..xx.x..x.xx.x..", cg2="x...g.x..x..g.xx", cg3="........x......x")
    s.master = dict(space='plate', wet=-3)
    return s
