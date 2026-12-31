"""Cozy: lo-fi for drawing and writing. Tine piano in G, mellow guitar, brushed late drums, a little tape wear and needle dust."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('cozy', 82, 16, swing16=0.60)
    s.kbps = 80
    s.loudness = -18.0
    s.chords(0, 'Gmaj9 | F#m7 B7b9 | Em9 | Dm9 G13 | Cmaj9 | Cm6 | Bm7 E7b9 | Am9 D13')
    s.chords(8, 'Gmaj9 | F#m7 B7b9 | Em9 | Dm9 G13 | Cmaj9 | Cm6 | Bm7 Bbdim7 | Am9 D9sus4')

    gt = s.part('guitar', **rack('jazz_guitar', level=-19, pan=0.12, delay=(3, 0.25, -17), human=(9, 0.08)))
    gt.play(0, """
      r.4 B4.2 D5.2 F#5.4 A5.2 G5.2 | E5.3 C#5.1 A4.4 r.2 D#5.2 F#5.2 A5.2 | G5.6 F#5.2 D5.4 B4.4 | r.2 C5.2 E5.2 A5.2 G5.4 E5.2 B4.2 |
      r.4 G4.2 B4.2 E5.4 D5.2 B4.2 | C5.3 Eb5.1 A5.4 G5.4 Eb5.4 | D5.4 A4.2 F#4.2 G#4.2 B4.2 D5.2 F5.2 | E5.6 C5.2 F#5.2 E5.2 B4.4""", vel=0.7)
    ep = s.part('rhodes', **rack('rhodes', level=-20.5, pan=-0.1, human=(10, 0.07), fx=[('hp', 110), ('tremolo', 4.6, 0.22, 1.0), ('chorus', 0.6, 1.8, 8, 0.4), ('drive', 3), ('lp', 5200)]))
    ep.comp(0, 16, "x------o--x-----", n=4, lo=54, hi=73, vel=0.62, strum=0.08)
    vb = s.part('vibes', **rack('vibes', level=-22.5, pan=0.35, human=(9, 0.08)))
    vb.play(8, """
      D5.6 B4.2 F#5.8 | r.8 r.2 C6.2 A5.2 F#5.2 | G5.6 B5.2 F#5.8 | r.8 r.2 B5.2 A5.2 F5.2 |
      E5.6 G5.2 D6.8 | r.4 C6.2 A5.2 Eb5.8 | D5.4 F#5.2 A5.2 Db6.4 G5.4 | G4.2 D5.2 C5.4 G5.8""", vel=0.62)
    gt.play(8, "r.128", vel=0.5)
    gt.play(9, "E4.4 C#4.4 r.8 | r.16 | F4.4 A4.4 r.8 | r.16 | r.8 G4.2 A4.2 C5.4 | r.32", vel=0.55)
    st = s.part('strings', **rack('strings', level=-27, fx=[('hp', 200), ('lp', 2600)]))
    st.pad(8, 8, n=3, lo=60, hi=76, vel=0.5, rootless=True)

    bass = s.part('bass', **rack('upright', level=-20, human=(9, 0.06)))
    one, two = "1.6 r.1 1.1' 5.4 8.2 <.2 |", "1.6 5.2' 1.6 <.2 |"
    bass.play(0, one + two + one + two + one + one + two + two, vel=0.75)
    bass.play(8, one + two + one + two + one + one + two + two, vel=0.78)

    d = s.drums('kit', kit='M:40', voices={'k': [('kick', {'f0': 50, 'dec': 0.18, 'click': 0.08, 'push': 1.2})], 's': ['sf', ('snap', {'gain': 0.35})]}, lay={'s': 16, 'h': 5, 'k': 3},
                levels=dict(k=-20.5, s=-23.5, h=-32), human=(6, 0.1), eq=dict(k=[('lp', 2500)], s=[('hp', 160), ('lp', 5500)], h=[('hp', 500), ('lp', 7500)]), rev=dict(s=-18))
    d.grid(0, 16, k="X......x..x..... X......x..x...o.", s="....X..g....X..g ....X..g.g..X...", h="x.o.x.ogx.o.x.o.")
    d.fill(7, dict(k="X......x..x.....", s="....X..g....X.gg", h="x.o.x.ogx.......", o="..........o....."))
    d.fill(15, dict(k="X......x........", s="....X..g....o...", h="x.o.x.og........"))
    s.master = dict(space='room', wet=2, wow=(4, 0.45), dust=-45, eq=[('hs', 7000, -3)], tilt=[0, 0, 0.5, 1, 1, 0.5, -1, -3, -6, -8], dip=-1.5)
    return s
