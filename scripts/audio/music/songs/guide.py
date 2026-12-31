"""Channel guide: a light, curious bossa. In the middle the band zaps through four channels without losing the beat."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('guide', 104, 20)
    s.loudness = -16.5
    s.chords(0, 'Fmaj9 | Em7b5 A7b9 | Dm9 | Cm9 F13 | Bbmaj9 | Bbm6 | Am7 D7b9 | Gm9 C13')
    s.chords(8, 'Dm9 | G13 | Dm9 | G13 | Gm9 | C13 | Am7 D7b9 | Gm7 C13')
    s.chords(16, 'Fmaj9 | Em7b5 A7b9 | Dm9 G13 | Gm9 C9sus4')

    tune = """
      r.2 C5.2 A5.2' G5.1 A5.1 r.2 E5.2 G5.2' r.2 | r.2 D5.2 G5.2' F5.1 G5.1 r.2 C#5.2 E5.2' r.2 |
      r.2 A4.2 F5.2' E5.1 F5.1 r.2 C5.2 A5.2 G5.2 | Eb5.3 D5.1 C5.2 Bb4.2 A4.2 C5.2 D5.2' r.2 |
      r.2 D5.2 A5.4 F5.2 D5.2 C5.2 D5.2 | r.2 Db5.2 G5.4 F5.2 Db5.2 Bb4.2 Db5.2 |
      C5.4 E5.2 G5.2 F#5.2 Eb5.2 D5.2' r.2 | Bb4.2 D5.2 F5.2 A5.2 G5.2 E5.2 D5.2' r.2"""
    end = """
      r.2 C5.2 A5.2' G5.1 A5.1 r.2 E5.2 G5.2' r.2 | r.2 D5.2 G5.2' F5.1 G5.1 r.2 C#5.2 E5.2' r.2 |
      r.2 A4.2 F5.2' E5.1 F5.1 r.2 B4.2 F5.2 E5.2 | F5.2' C6.2' Bb5.4 F6.6 r.2"""
    mar = s.part('marimba', **rack('marimba', level=-20.5))
    mar.play(0, tune, vel=0.78)
    mar.play(16, end, vel=0.8)
    fl = s.part('flute', **rack('flute', level=-21.5, pan=0.12))
    fl.play(4, "r.2 D5.2 A5.4v F5.2 D5.2 C5.2 D5.2 | r.2 Db5.2 G5.4v F5.2 Db5.2 Bb4.2 Db5.2 | C5.4 E5.2 G5.2 F#5.2 Eb5.2 D5.2' r.2 | Bb4.2 D5.2 F5.2 A5.2 G5.2 E5.2 D5.2' r.2", vel=0.66)
    fl.play(16, end, vel=0.7)

    # four channels, two bars each
    s.part('ch_baroque', **rack('harpsichord', level=-20.5)).play(8, "F5.1 E5.1 F5.1 A5.1 D6.2' A5.2' F5.1 E5.1 D5.1 C5.1 A4.2' D5.2' | B4.1 D5.1 F5.1 A5.1 G5.2' F5.2' E5.1 D5.1 C5.1 B4.1 G4.2' r.2", vel=0.8)
    s.part('ch_surf', **rack('twang', level=-20.5)).play(10, "D5.2 D5.1 F5.1 r.1 A5.3 G5.2 F5.2 D5.2 C5.2 | D5.6 B4.2/ G4.4v r.4", vel=0.82)
    s.part('ch_island', **rack('steel', level=-20.5)).play(12, "r.2 D5.2' F5.2' A5.1 Bb5.1 r.1 A5.1 F5.2' D5.2' F5.2' | E5.3 G5.3 A5.2 G5.2' E5.2' D5.2' r.2", vel=0.8)
    s.part('ch_noir', **rack('muted', level=-20.5)).play(14, "r.2 E5.2^ G5.3 E5.1 F#5.4^v Eb5.2 D5.2 | Bb4.2 D5.2 F5.3^ G5.1 E5.4v\\ r.4", vel=0.8)

    bass = s.part('bass', **rack('upright', level=-19.5))
    one, two = "1.6 5.2 _5.6 <.2 |", "1.6 5.2 1.6 <.2 |"
    bass.play(0, one + two + one + two + one + one + two + two, vel=0.78)
    bass.play(8, one * 6 + two + two, vel=0.78)
    bass.play(16, one + two + two + "1.4 5.2 8.2 1.3 1.1 5.2 r.2", vel=0.8)
    gtr = s.part('guitar', **rack('nylon', level=-24))
    gtr.comp(0, 19, "o..x..x...x..x.. x..x..x...x..o..", n=4, lo=52, hi=71, vel=0.62, strum=0.12, gate=0.8)
    gtr.comp(19, 1, "x..x..x.x-------", n=4, lo=52, hi=71, vel=0.62, strum=0.12)
    ep = s.part('rhodes', **rack('rhodes', level=-27, pan=-0.15))
    ep.pad(0, 20, n=4, lo=55, hi=74, vel=0.5, rootless=True)
    pz = s.part('pizz', **rack('pizz', level=-26, pan=-0.35))
    pz.comp(0, 8, "....x.......x.x.", n=2, lo=62, hi=77, vel=0.6)
    pz.comp(16, 3, "....x.......x.x.", n=2, lo=62, hi=77, vel=0.6)
    s.part('celesta', **rack('celesta', level=-26)).play(3, "r.12 D6.2' F6.2' | r.16 | r.16 | r.16 | r.8 r.2 E6.1 G6.1 A6.2' r.2 | r.144 | r.12 E6.2' G6.2' | r.16 | r.8 r.2 G6.1 A6.1 C7.2' r.2", vel=0.6)

    d = s.drums('kit', kit='M:40', levels=dict(k=-24, s=-24, h=-31, cy=-32))
    d.grid(0, 20, k="x..o....x..o....", rim="x..x..x...x..x..", shk="o.gxo.gxo.gxo.gx", p="....x.......x...")
    d.fill(7, dict(rim="x..x..x.x.x.xxo.", k="x..o....x.......", shk="o.gxo.gx........"))
    d.fill(19, dict(rim="x..x..x.X.......", k="x..o....X.......", splash="........x......."))
    # A burst of tuning noise whenever the channel changes.
    z = s.drums('zap', voices={'ago1': ('chipnoise', {'dec': 0.09, 'rate': 9000}), 'ago2': ('chipnoise', {'dec': 0.05, 'rate': 16000})}, levels=dict(pc=-31), rev=dict(pc=None), eq=dict(pc=[('hp', 700), ('lp', 6500)]))
    for b in (8, 10, 12, 14, 16):
        z.grid(b - 1, 1, ago1="..............x.", ago2="...............x")
    s.master = dict(space='room', wet=0)
    return s
