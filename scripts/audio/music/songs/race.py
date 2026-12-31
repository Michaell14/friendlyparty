"""Race: eurobeat in A minor. Galloping octaves, clipped riff, a build, and a sixteen-bar chorus on IV-V-iii-vi."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('race', 154, 32)
    s.chords(0, 'Am | F | G | Em | Am | F | G | E7')
    s.chords(8, 'Dm | G | C | Am | Dm | E7sus4 | E7 | E7')
    s.chords(16, 'F | G | Em7 | Am | F | G | C | E7 | F | G | Em7 | Am | Dm | E7 | Am | Am')

    r = """A4.1 r.1 A4.1 C5.1 r.1 D5.1 r.1 E5.1 r.1 G5.1 r.1 E5.1 D5.1 C5.1 D5.1 r.1 | C5.1 r.1 C5.1 D5.1 r.1 F5.1 r.1 A5.1 r.1 G5.1 r.1 F5.1 E5.1 D5.1 C5.1 r.1 |
      D5.1 r.1 D5.1 E5.1 r.1 G5.1 r.1 B5.1 r.1 A5.1 r.1 G5.1 F5.1 E5.1 D5.1 r.1 |"""
    riff = s.part('riff', **rack('syn_super', level=-18.5, opts=dict(voices=5, detune=12, a=0.002, d=0.14, s=0.4, r=0.05, cut=3000, env=5000, fd=0.1), delay=(3, 0.3, -16), gate=0.85))
    riff.play(0, r + "E5.1 r.1 E5.1 G5.1 r.1 B5.1 r.1 B5.1 r.1 A5.1 r.1 G5.1 E5.2 D5.1 B4.1 |" + r + "E5.2 G#5.2 B5.2 D6.2 C6.2 B5.2 G#5.2 E5.2", vel=0.88)
    hb = s.part('brass', **rack('brass', level=-22, pan=0.2))
    hb.play(4, "[A4 C5 E5].2' r.14 | [A4 C5 F5].2' r.14 | [B4 D5 G5].2' r.14 | [G#4 B4 E5].8 [B4 D5 G#5].8", vel=0.85)
    pre = "F5.6 E5.2 D5.4 F5.4 | G5.6 F5.2 D5.4 B4.4 | E5.6 D5.2 C5.4 E5.4 | A5.6 G5.2 E5.8 | F5.4 A5.4 D6.4 C6.4 | B5.6 A5.2 E5.8 | G#5.2 A5.2 B5.2 G#5.2 B5.2 C6.2 D6.2 B5.2 | E6.8v r.8"
    tp = s.part('trumpet', **rack('trumpet', level=-19.5, pan=-0.1))
    tp.play(8, pre, vel=0.85)
    hb.play(8, "[A4 D5].14 r.2 | [G4 B4].14 r.2 | [G4 C5].14 r.2 | [A4 C5].14 r.2 | [A4 D5 F5].14 r.2 | [A4 B4 E5].14 r.2 | [G#4 B4 E5].14 r.2 | [B4 D5 G#5].8 r.8", vel=0.6)

    c1 = "A5.3 C6.3 A5.2 C6.3 D6.3 C6.2 | B5.3 D6.3 B5.2 D6.3 E6.3 D6.2 |"
    chorus = c1 + """ G5.3 B5.3 G5.2 E6.6v D6.2 | C6.2 B5.2 A5.8v r.2 E5.2 | F5.3 A5.3 C6.2 A5.3 C6.3 F6.2 | E6.3 D6.3 B5.2 D6.4 G5.4 | E6.6v D6.2 C6.4 G5.4 | B5.3 C6.3 B5.2 G#5.4 E5.4 |""" + c1 + """
      G5.3 B5.3 E6.2 G6.6v E6.2 | E6.3 D6.1 C6.4 A5.4 C6.4 | D6.3 F6.3 D6.2 A5.3 D6.3 F6.2 | E6.3 D6.3 B5.2 G#5.3 B5.3 D6.2 | A5.2' E6.2' D6.4 A6.8v | r.4 E5.2 G5.2 A5.2' A5.2' C6.2 D6.2"""
    ld = s.part('lead', **rack('syn_lead', level=-17.5, delay=(3, 0.32, -14)))
    ld.play(16, chorus, vel=0.85)
    st = s.part('strings', **rack('strings_hi', level=-21.5))
    st.play(16, chorus, vel=0.7)
    gl = s.part('sparkle', **rack('syn_arp', level=-25.5, pan=0.3, opts=dict(duty=0.25, cut=900, env=5000, fd=0.08, r=0.12), delay=(3, 0.4, -14)))
    gl.arp(16, 15, [0, 1, 2, 3, 2, 1, 3, 2], step=1, n=3, lo=69, hi=88, vel=0.6, accents=[1, .6, .8, .6, .95, .6, .8, .6])
    pad = s.part('pad', **rack('syn_pad', level=-26, duck=(6, 3)))
    pad.pad(0, 32, n=4, lo=55, hi=74, vel=0.8, rootless=False)
    gt = s.part('guitar', **rack('crunch', level=-24.5))
    gt.comp(0, 8, "x-..x-x.x-..x.x.", n=3, lo=52, hi=69, vel=0.75, rootless=False, gate=0.6)
    gt.comp(8, 6, "x-------x-------", n=3, lo=52, hi=69, vel=0.75, rootless=False)
    gt.comp(14, 1, "x.x.x.x.x.x.x.x.", n=3, lo=52, hi=69, vel=0.7, rootless=False, gate=0.6)
    gt.comp(15, 1, "x-------........", n=3, lo=52, hi=69, vel=0.85, rootless=False)
    gt.comp(16, 16, "x-----x-x-x---x-", n=3, lo=52, hi=69, vel=0.8, rootless=False)
    sol = s.part('solo_guitar', **rack('crunch', inst='M:0:29', level=-21.5, pan=-0.3, vib=(60, 0.15), delay=(4, 0.3, -16), fx=[('hp', 200), ('drive', 6), ('pk', 2800, -3, 0.9), ('hs', 5500, -5)]))
    sol.play(15, "r.8 E5.1 G#5.1 B5.1 D6.1 E6.4^", vel=0.85)
    sol.play(19, "r.8 r.2 A5.1 C6.1 E6.4^v", vel=0.8)
    sol.play(23, "r.8 E6.1 D6.1 B5.1 G#5.1 B5.4^v", vel=0.8)
    sol.play(31, "r.8 E5.1 G5.1 A5.1 C6.1 D6.1 E6.3^", vel=0.85)

    bass = s.part('bass', **rack('syn_bass', level=-18, opts=dict(cut=700, env=2600, d=0.10, r=0.03), duck=(3, 1.5)))
    gal = "1.1 r.1 8.1 1.1 1.1 r.1 8.1 1.1 1.1 r.1 8.1 1.1 1.1 r.1 8.1 1.1 |"
    octv = "1.2' 8.2' 1.2' 8.2' 1.2' 8.2' 1.2' 8.2' |"
    bass.play(0, gal * 8, vel=0.85)
    bass.play(8, octv * 6 + "1.1 1.1 8.1 1.1 1.1 1.1 8.1 1.1 1.1 1.1 8.1 1.1 1.1 1.1 8.1 1.1 | 1.4! r.4 1.1 1.1 3.1 3.1 5.1 5.1 7.1 7.1", vel=0.85)
    bass.play(16, octv * 15 + "1.2' 8.2' 1.2' 8.2' 1.2' 8.2' 7.2 5.2", vel=0.9)
    pk = s.part('bass_pick', **rack('picked', level=-22))
    pk.double(bass)

    d = s.drums('kit', kit='M:16', voices={'k': [('kick', {'f0': 52, 'dec': 0.2}), ('sf', {'gain': 0.5})], 's': ['sf', ('snare', {'gain': 0.6, 'dec': 0.12})], 'clap': 'clap', 'h': 'hat', 'o': 'ohat', 't1': ('tom', {'f0': 170}), 't3': ('tom', {'f0': 130}), 't5': ('tom', {'f0': 95})},
                levels=dict(k=-18.5, s=-20, h=-29, cy=-29, t=-23), human=(1, 0.05))
    d.grid(0, 32, k="X...X...X...X...", s="....X.......X...", clap="....x.......x...", h="x.gxx.gxx.gxx.gx", o="..x...x...x...x.")
    d.grid(16, 16, ride="x.x.x.x.x.x.x.x.")
    d.fill(14, dict(k="X...X...X...X...", s="x.x.x.x.xxxxxxxx", h="x.x.x.x.x.x.x.x."))
    d.fill(15, dict(k="X.......X...X...", s="X...............", t1="........xx......", t3="..........xx....", t5="............XX..", clap="..............X.", cr="X..............."))
    d.fill(7, dict(k="X...X...X...X.X.", s="....X..x..X.X.XX", h="x.gxx.gx........", clap="....x..........."))
    d.fill(23, dict(k="X...X...X...X...", s="....X...X.X.XXXX", h="x.gxx.gx........", clap="....x..........."))
    d.fill(31, dict(k="X...X...X...X...", s="....X.......X.XX", h="x.gxx.gxx.gx....", t1="........xx......", t3="..........x.....", clap="....x.......x..."))
    for b, c in ((0, 'cr'), (8, 'cr2'), (16, 'cr'), (20, 'cr2'), (24, 'cr'), (28, 'cr2')):
        d.grid(b, 1, **{c: "X..............."})
    rz = s.drums('rise', voices={'whi': ('rise', {'sec': 3.0})}, levels=dict(pc=-27), eq=dict(pc=[('hp', 400)]))
    rz.grid(16, 1, whi="X...............")
    s.master = dict(space='plate', wet=-4)
    return s
