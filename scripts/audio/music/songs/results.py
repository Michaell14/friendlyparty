"""Results: warm, bouncy shuffle in B flat with a dance-band front line and hand claps."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('results', 118, 24, swing8=0.64)
    s.chords(0, 'Bb | D7 | Gm | Bb7/F | Eb | Edim7 | Bb/F G7 | C7 F7')
    s.chords(8, 'Bb | D7 | Gm | Bb7/F | Eb | Edim7 | Bb/F G7 | Cm7 F9sus4')
    s.chords(16, 'Eb | Edim7 | Bb/F | G7 | C7 | C9 | F7sus4 | F7')

    first = """
      F5.2 G5.2 F5.2' D5.2 r.2 Bb4.2 D5.2 F5.2 | F#5.4 E5.2 F#5.2 A5.4 r.2 F#5.2 |
      G5.2 A5.2 G5.2' D5.2 r.2 Bb4.2 D5.2 G5.2 | Ab5.4 G5.2 F5.2 D5.4 r.4 |
      G5.2 Ab5.2 G5.2' Eb5.2 r.2 Bb4.2 Eb5.2 G5.2 | G5.4^ F5.2 E5.2 Bb5.4 r.2 G5.2 |"""
    cl = s.part('clarinet', **rack('clarinet', level=-19.5, pan=-0.15))
    cl.play(0, first + "F5.2 D5.2 Bb4.2 D5.2 F5.2 B4.2 D5.2 G5.2 | E5.4 G5.4 F5.2 A5.2 C6.2' r.2", vel=0.8)
    tpt = s.part('trumpet', **rack('trumpet', level=-20, pan=0.1))
    tpt.play(8, first + "D6.2 Bb5.2 F5.2 D5.2 B5.2 G5.2 F5.2 D5.2 | Bb4.2' F5.2' Eb5.4 Bb5.4v r.4", vel=0.78)
    cl.play(8, """
      r.8 D6.2 C6.2 Bb5.2' F5.2' | r.8 C6.2 A5.2 F#5.2' D5.2' | r.8 D6.2 Bb5.2 G5.2' D5.2' | r.8 F5.2 Ab5.2 Bb5.2 D6.2 |
      Eb6.4 r.4 r.2 G5.2 Bb5.2 Eb6.2 | E6.4 r.4 r.2 G5.2 Bb5.2 Db6.2 | F6.6 D6.2 F6.4 D6.4 | C6.4 G5.4 F5.4 r.4""", vel=0.6)
    sx = s.part('tenor', **rack('tenor', level=-19.5, pan=0.05))
    sx.play(16, """
      Bb4.6^ G4.2 Eb4.4 F4.2 G4.2 | G4.6 E4.2 Db4.4 E4.2 G4.2 | F4.6 D4.2 Bb3.4 D4.2 F4.2 | B3.4 D4.4 G4.6v r.2 |
      E4.2 F4.2 G4.4 Bb4.2 A4.2 G4.2 E4.2 | D4.4 E4.4 G4.4 Bb4.4 | C5.6^ Bb4.2 C5.2 Eb5.4 C5.2 | A4.2 C5.2 A4.2 F4.2 G4.2' A4.2' r.4""", vel=0.82)
    bone = s.part('trombone', **rack('trombone', level=-22.5))
    line = "F4.10 r.2 F4.2 F4.2 | F#4.10 r.2 F#4.2 F#4.2 | G4.10 r.2 G4.2 G4.2 | Ab4.10 r.2 Ab4.2 Ab4.2 | G4.10 r.2 G4.2 G4.2 | Bb4.10 r.2 Bb4.2 Bb4.2 |"
    bone.play(0, line + "Bb4.6 r.2 B4.6 r.2 | Bb4.6 r.2 A4.2' A4.2' A4.2' r.2", vel=0.6)
    bone.play(8, line + "Bb4.6 r.2 B4.6 r.2 | G4.6 r.2 F4.6 r.2", vel=0.66)
    st = s.part('strings', **rack('strings_hi', level=-23))
    st.play(16, "G5.16 | Bb5.16 | Bb5.8 F5.8 | B5.8 D6.8 | C6.16 | Bb5.8 D6.8 | C6.8 Bb5.8 | A5.8 C6.4 r.4", vel=0.6)

    bass = s.part('bass', **rack('upright', level=-18.5))
    walk, two = "1.4 3.4 5.4 <.4 |", "1.4 5.4 1.4 <.4 |"
    bass.play(0, walk * 2 + "1.4 3.4 5.4 <.4 |" + walk + walk * 2 + two + two, vel=0.8)
    bass.play(8, walk * 2 + "1.4 3.4 5.4 <.4 |" + walk + walk * 2 + two + two, vel=0.82)
    bass.play(16, walk + "1.4 3.4 5.4 <.4 |" + "1.4 _5.4 1.4 <.4 |" + walk * 3 + "1.4 5.4 8.4 7.4 | 1.4 3.4 5.2' 5.2' r.4", vel=0.82)
    pn = s.part('piano', **rack('honky', level=-23, pan=-0.3))
    pn.comp(0, 15, "....X.......X.x. ....X.o.....X...", n=4, lo=58, hi=77, vel=0.66, rootless=False)
    pn.comp(16, 7, "....X...x...X.x. ....X.o.....X...", n=4, lo=58, hi=77, vel=0.66, rootless=False)
    pn.play(15, "[Eb4 G4 Bb4].2' r.2 [Eb4 G4 Bb4].4 [Eb4 G4 C5].4 r.4", vel=0.66)
    pn.play(23, "[Eb4 A4 C5].2 r.2 [Eb4 A4 C5].2 r.2 [Eb4 A4 C5].2' [Eb4 A4 C5].2' r.4", vel=0.7)
    uke = s.part('uke', **rack('uke', level=-25))
    uke.comp(0, 23, "x.o.X.o.x.o.X.o.", n=4, lo=62, hi=78, vel=0.6, strum=0.1, gate=0.6, rootless=False)
    gl = s.part('glock', **rack('glock', level=-27))
    gl.play(8, "F6.2 G6.2 F6.2 r.10 | r.128 r.112", vel=0.6)
    gl.play(12, "G6.2 Ab6.2 G6.2 r.10 | r.16 | r.16 | Bb5.2 F6.2 Eb6.4 Bb6.4 r.4", vel=0.6)
    gl.play(22, "r.16 | r.12 F6.2 A6.2", vel=0.55)

    d = s.drums('kit', kit='M:1', levels=dict(k=-20.5, s=-22, h=-30.5, pc=-26, cy=-31))
    d.grid(0, 24, k="x.......x.....o.", s="....x..g....x..g", h="x.o.x.o.x.o.x.o.", o="................")
    d.grid(8, 16, ride="x...x.o.x...x.o.")
    d.mute(8, 16, lanes=['h'])
    d.grid(8, 16, p="....x.......x...")
    d.grid(8, 1, cr="x...............")
    d.grid(16, 1, cr2="x...............")
    c = s.drums('claps', voices={'clap': ['sf', ('clap', {'gain': 0.7})]}, levels=dict(s=-22.5, h=-32), lay={'clap': -4}, rev=dict(s=-13))
    c.grid(0, 23, clap="....x.......x...", tamb="..o...o...o...o.")
    c.grid(23, 1, clap="....x.......x.x.", tamb="..o...o...o...o.")
    d.fill(7, dict(k="x.......x.......", s="....x..g..o.x.x."))
    d.fill(15, dict(k="x...x...x.......", s="x...x...x...o.oo", cr="........x......."))
    d.fill(23, dict(k="x.......x.x.....", s="....x...x.x.g.ox"))
    s.master = dict(space='room', wet=1)
    return s
