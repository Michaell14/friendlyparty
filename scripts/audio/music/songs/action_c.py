"""Action C: drum and bass in F minor. A clipped synth hook, reese bass, long strings on top, a half-time drop, then everything again."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('action_c', 172, 40)
    a = 'Fm | Fm | Db | Eb | Fm | Fm | Db | C7'
    b = 'Fm9 | Dbmaj7 | Abmaj7 | Eb | Fm9 | Dbmaj7 | Bbm7 | C7'
    s.chords(0, a)
    s.chords(8, b)
    s.chords(16, b.replace('Bbm7 | C7', 'Bbm7 | C7b9'))
    s.chords(24, 'Dbmaj7 | Eb | Fm7 | Ab/C | Dbmaj7 | Eb | Gm7b5 | C7')
    s.chords(32, a)

    h = "F5.1 r.1 F5.1 Ab5.1 r.1 F5.1 "
    hook = h + "C6.2 Bb5.1 r.1 Ab5.2 G5.1 r.1 Eb5.2 | " + h + "Eb5.2 C5.4 r.4 | Db5.1 r.1 Db5.1 F5.1 r.1 Db5.1 Ab5.2 F5.1 r.1 Ab5.2 C6.1 r.1 Ab5.2 | G5.4 Eb5.2 Bb4.2 Eb5.2 F5.2 G5.2 Bb5.2 |"
    hook2 = h + "C6.2 Bb5.1 r.1 Ab5.2 G5.1 r.1 Eb5.2 | F5.1 r.1 F5.1 Ab5.1 r.1 C6.1 Eb6.2 C6.4 r.4 | Db5.1 r.1 Db5.1 F5.1 r.1 Db5.1 Ab5.2 F5.1 r.1 Ab5.2 C6.1 r.1 Ab5.2 | G5.2 E5.2 C5.2 E5.2 G5.2 Bb5.2 C6.4!"
    ld = s.part('hook', **rack('syn_super', level=-18.5, opts=dict(voices=5, detune=11, a=0.002, d=0.16, s=0.45, r=0.06, cut=2600, env=5200, fd=0.12), delay=(3, 0.35, -15), gate=0.8))
    ld.play(0, hook + hook2, vel=0.85)
    ld.play(32, hook + hook2, vel=0.92)
    sp = s.part('spiccato', **rack('spiccato', level=-21.5, pan=-0.2))
    sp.play(0, hook + hook2, vel=0.7, transpose=-12)
    sp.play(32, hook + hook2, vel=0.85, transpose=-12)
    motor = lambda *n: ' '.join(f'{x}.2' for x in n) + ' | '
    ost = (motor('F4', 'C5', 'F4', 'Ab4', 'F4', 'C5', 'G4', 'Ab4') + motor('F4', 'C5', 'F4', 'Ab4', 'F4', 'C5', 'Db5', 'C5') + motor('Eb4', 'C5', 'Eb4', 'Ab4', 'Eb4', 'C5', 'Db5', 'C5') + motor('Eb4', 'Bb4', 'Eb4', 'G4', 'Eb4', 'Bb4', 'Ab4', 'G4')
           + motor('F4', 'C5', 'F4', 'Ab4', 'F4', 'C5', 'G4', 'Ab4') + motor('F4', 'C5', 'F4', 'Ab4', 'F4', 'C5', 'Db5', 'C5') + motor('F4', 'Db5', 'F4', 'Bb4', 'F4', 'Db5', 'C5', 'Bb4') + motor('E4', 'C5', 'E4', 'Bb4', 'E4', 'C5', 'Bb4', 'G4'))
    sp.play(8, ost + ost.rstrip('| '), vel=0.72)

    tune = """C6.12 Bb5.2 Ab5.2 | Ab5.12 F5.4 | G5.8 Eb5.4 C5.4 | Bb5.8 G5.4 Eb5.4 | C6.12 Eb6.4 | F6.8 Eb6.4 C6.4 | Db6.8 Bb5.4 Ab5.4 | G5.4 Bb5.4 E5.4 G5.4 |"""
    st = s.part('strings', **rack('strings_hi', level=-19, pan=0))
    st.play(8, tune + "C6.12 Bb5.2 Ab5.2 | Ab5.8 Db6.8 | C6.8 G5.4 Eb5.4 | Bb5.8 Eb6.4 G5.4 | Ab5.12 C6.4 | F6.8 Ab6.8 | F6.4 Eb6.4 Db6.4 Bb5.4 | E6.8 G6.4 Bb5.4", vel=0.8)
    st.play(32, "C5.16 | C5.16 | Db5.16 | Eb5.16 | F5.16 | Ab5.16 | F5.16 | E5.8 G5.8", vel=0.55)
    hn = s.part('horns', **rack('horn', level=-23.5))
    hn.play(16, "F4.6 G4.2 Ab4.8 | F4.12 Ab4.4 | Eb4.6 F4.2 G4.8 | G4.12 Bb4.4 | Ab4.6 G4.2 F4.8 | Ab4.12 C5.4 | Bb4.8 F4.8 | G4.8 E4.8", vel=0.7)

    # half-time middle: glassy keys, wide pad
    bl = s.part('bell', **rack('syn_bell', level=-19.5, delay=(6, 0.45, -12)))
    bl.play(24, "r.2 C6.2 Ab5.2 F5.2 C6.4 Ab5.4 | r.2 Bb5.2 G5.2 Eb5.2 Bb5.4 G5.4 | r.2 C6.2 Ab5.2 Eb5.2 Ab5.4 C6.4 | Eb6.8 C6.8 | r.2 C6.2 Ab5.2 F5.2 C6.4 F6.4 | r.2 G6.2 Eb6.2 Bb5.2 G5.4 Bb5.4 | r.2 Bb5.2 Db6.2 F6.2 Db6.4 G5.4 | E5.2 G5.2 Bb5.2 C6.2 E6.8", vel=0.8)
    pad = s.part('pad', **rack('syn_pad', level=-24))
    pad.pad(24, 8, n=4, lo=53, hi=72, vel=0.8)
    pad.pad(8, 16, n=3, lo=53, hi=70, vel=0.5)

    rs = s.part('bass', line=dict(osc='reese', glide=0.03, attack=0.004, release=0.05, vibrato=(5, 0, 1), filter=(260, 1500, 1.1)), lo=29, level=-18, rev=None, human=(1, 0.05), gate=0.94, duck=(5, 2.5), fx=[('hp', 60), ('drive', 6), ('phaser', 0.22, 300, 1600, 4, 0.35)])
    sub = s.part('bass_sub', voice='chiptri', opts={}, lo=29, level=-20.5, rev=None, mono=True, human=(0, 0.02), gate=0.92, duck=(5, 2.5), fx=[('hp', 30), ('lp4', 170)])
    p1, p2 = "1.6 1.2 r.2 7.2 _5.2 7.2 |", "1.4 r.2 8.2 7.2 5.2 r.2 <.2 |"
    for q in (rs, sub):
        q.play(0, (p1 + p2) * 4, vel=0.9)
        q.play(8, (p1 + p2) * 7 + p1 + "1.4 5.4 3.4 5.4 |", vel=0.85)
        q.play(24, "1.12 5.4 | 1.12 5.4 | 1.12 5.4 | 1.12 <.4 | 1.12 5.4 | 1.12 5.4 | 1.8 5.8 | 1.2 1.2 1.2 1.2 1.2 1.2 1.2 1.2", vel=0.8)
        q.play(32, (p1 + p2) * 4, vel=0.95)

    d = s.drums('kit', kit='M:16', voices={'k': ['sf', ('kick', {'dec': 0.16, 'gain': 0.9})], 's': ['sf', ('snare', {'f0': 215, 'gain': 0.9, 'dec': 0.13})], 'rise': 'rise'},
                levels=dict(k=-19, s=-18.5, h=-28, cy=-29, t=-23, pc=-29), human=(2, 0.08), rev=dict(s=-20))
    step = dict(k="X.........X..... X.........X..x..", s="....X..g.g..X..g ....X..g.gg.X.g.", h="x.xgx.xgx.xgx.xg")
    d.grid(0, 24, step)
    d.grid(8, 16, ride="X.x.X.x.X.x.X.x.")
    d.grid(24, 6, k="X.........x.....", s="........X......g", h="..x...x...x...x.")
    d.grid(30, 2, k="X.......X.......", s="x...x...x...x... x.x.x.x.xxxxXXXX")
    d.grid(32, 8, step, vel=1.0)
    d.grid(32, 8, ride="X.x.X.x.X.x.X.x.")
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr'), (24, 'cr'), (32, 'cr'), (36, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    amen = dict(k="X.X.......XX....", s="....X..X.X..X.gX", h="x.x.x.x.x.x.x.x.")
    for b in (3, 11, 19, 35):
        d.fill(b, amen)
    for b in (7, 23, 39):
        d.fill(b, dict(k="X..X..X...X.....", s="..X..X..X.XXX.XX", h="x.x.x.x........."))
    d.fill(15, dict(k="X..X..X.X..X..X.", s="..X..X..X...X.gX", h="x.x.x.x.x.x.x.x."))
    r = s.drums('rise', voices={'whi': ('rise', {'sec': 2.7})}, levels=dict(pc=-28), eq=dict(pc=[('hp', 400)]))
    r.grid(32, 1, whi="X...............")
    s.master = dict(space='plate', wet=-3)
    return s
