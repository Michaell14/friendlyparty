"""Space: weightless D lydian. Interlocking arpeggios, slow pads, a glass melody with long echoes, a soft pulse underneath."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('space', 96, 20)
    s.kbps = 88
    s.loudness = -17.0
    s.chords(0, 'Dmaj9 | Dmaj9 | E/D | E/D | Bm9 | Bm9 | Gmaj7#11 | Gmaj7#11')
    s.chords(8, 'Dmaj9 | E/D | F#m7 | C#m7 | Gmaj9 | F#m7 | Em9 | A9sus4')
    s.chords(16, 'Bbmaj7#11 | C6 | Gmaj9 | A9sus4')

    a1 = s.part('arp1', **rack('syn_arp', level=-21.5, pan=-0.35, opts=dict(duty=0.35, cut=500, env=2600, fd=0.13, r=0.3, q=1.6), delay=(3, 0.45, -12)))
    a1.arp(0, 20, [0, 2, 1, 3, 2, 4, 3, 1], step=1, n=4, lo=59, hi=78, vel=0.6, accents=[1, .6, .7, .6, .85, .6, .7, .6], rootless=False)
    a1.dyn(0, 4, 0.6, 1.0)
    a2 = s.part('arp2', **rack('syn_bell', level=-25, pan=0.4, opts=dict(ratio=2.0, index=1.0, idecay=0.2, d=0.5, r=0.4), delay=(3, 0.5, -12)))
    # Six against eight: the second pattern drifts across the bar line and comes home every three beats.
    a2.arp(4, 16, [3, 2, 1, 0, 1, 2], step=2, n=4, lo=71, hi=90, vel=0.55, rootless=False)
    pad = s.part('pad', **rack('syn_pad', level=-21, opts=dict(voices=7, detune=13, a=0.7, d=1.5, s=0.9, r=1.6, cut=1100, env=900, fd=1.8), rev=-6))
    pad.pad(0, 20, n=4, lo=50, hi=71, vel=0.8, rootless=False)
    air = s.part('choir', **rack('choir', inst='M:0:91', level=-26, rev=-6))
    air.pad(8, 12, n=3, lo=62, hi=79, vel=0.6)

    ld = s.part('glass', **rack('syn_bell', level=-18.5, pan=0, opts=dict(ratio=3.0, index=1.3, idecay=0.45, a=0.006, d=1.8, r=0.9), rev=-8, delay=(6, 0.5, -10)))
    ld.play(2, "r.4 F#5.4 G#5.4 B5.4 | E6.12 C#6.4 | D6.8 C#6.4 A5.4 | F#5.16 | r.4 B5.4 C#6.4 F#6.4 | D6.12 r.4", vel=0.75)
    ld.play(8, """F#5.6 E5.2 A5.8 | G#5.6 B5.2 E6.8 | C#6.6 B5.2 A5.4 E5.4 | G#5.12 E5.4 | D5.2' A5.2' G5.4 D6.8 | C#6.6 A5.2 F#5.8 | B5.6 A5.2 F#5.4 D5.4 | E5.12 r.4 |
      D5.6 F5.2 A5.4 E6.4 | E6.6 D6.2 A5.4 G5.4 | F#5.6 B5.2 D6.8 | B5.8 E5.8""", vel=0.78)
    sw = s.part('lead', **rack('syn_lead', level=-21, pan=0.15, rev=-8, line=dict(osc='sine', glide=0.16, attack=0.12, release=0.35, vibrato=(4.8, 22, 0.35)), delay=(6, 0.4, -13)))
    sw.play(12, "D5.16 | E5.16 | D5.8 B4.8 | E5.16 | D5.8 A5.8 | G5.8 E5.8 | D5.8 F#5.8 | B4.12 r.4", vel=0.7)

    bass = s.part('bass', **rack('syn_bass', level=-19.5, lo=33, opts=dict(cut=260, env=500, d=0.5, sub=0.9, r=0.35, a=0.02, sus=0.85), fx=[('hp', 34), ('drive', 3)]))
    bass.play(0, "1.12 r.4 | 1.10 5.6 | 1.12 r.4 | 1.10 5.6 | 1.12 r.4 | 1.10 5.6 | 1.12 r.4 | 1.10 5.6", vel=0.8)
    bass.play(8, "1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 5.2 8.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 8.2 5.4 | 1.10 5.2 8.4", vel=0.82)

    d = s.drums('kit', voices={'k': ('kick', {'f0': 46, 'dec': 0.28, 'click': 0.06, 'push': 1.1}), 's': ('snap', {}), 'h': ('hat', {'dec': 0.018}), 'shk': 'shaker', 'cr': ('crash', {}), 'whi': ('rise', {'sec': 4.5, 'lo': 250, 'hi': 3000}), 'whi2': 'rise'},
                levels=dict(k=-21.5, s=-26, h=-32.5, cy=-31, pc=-31), human=(1, 0.06), rev=dict(s=-9, h=-18, cy=-8))
    d.grid(4, 16, k="X.........x.....", h="....g..o....g..o")
    d.grid(8, 12, s="........X.......", shk="g.o.g.o.g.o.g.o.")
    d.grid(16, 4, k="X.....x...x.....")
    d.grid(8, 1, cr="x...............", whi="x...............")
    d.grid(16, 1, cr="x...............")
    s.master = dict(space='big', wet=-3, drive=-3, tilt=[0, 0, 0.5, 1, 1, 0, -1, -2, -2, -2])
    return s
