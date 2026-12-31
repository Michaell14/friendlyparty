"""Quiz: thinking music in A minor. A clockwork marimba figure with a rising chromatic question on top; pressure builds, then resets."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('quiz', 92, 20)
    s.kbps = 88
    s.loudness = -17.0
    s.chords(0, 'Am | AmM7/G# | Am7/G | F#m7b5 | Fmaj7 | Dm6/F | E7sus4 | E7')
    s.chords(8, 'Dm9 | G9 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am | A7b9')
    s.chords(16, 'Dm6 | Am/C | B7b5 | E7b9')

    mb = s.part('marimba', **rack('marimba', level=-20, pan=-0.25))
    # The figure keeps its shape; one inner voice sinks a semitone per bar.
    fig = lambda x, y='E4', z='C5': f"A4.1' {y}.1' {z}.1' {y}.1' {x}.1' {y}.1' {z}.1' {y}.1' A4.1' {y}.1' {z}.1' {y}.1' {x}.1' {y}.1' {z}.1' {y}.1' |"
    mb.play(0, fig('A4') + fig('G#4') + fig('G4') + fig('F#4') + fig('F4') + fig('F4', 'D4', 'B4') + "A4.1' E4.1' B4.1' E4.1' D5.1' E4.1' B4.1' E4.1' A4.1' E4.1' B4.1' E4.1' D5.1' E4.1' B4.1' E4.1' |"
            + "G#4.1' E4.1' B4.1' E4.1' D5.1' E4.1' B4.1' E4.1' G#4.1' E4.1' B4.1' E4.1' E5.1' D5.1' B4.1' G#4.1'", vel=0.62)
    mb.arp(8, 12, [0, 1, 2, 1, 3, 1, 2, 1], step=1, n=4, lo=57, hi=76, vel=0.6, accents=[1, .6, .75, .6, .9, .6, .75, .6], gate=0.45, rootless=False)
    vb = s.part('vibes', **rack('vibes', level=-19.5, pan=0.15))
    vb.play(0, """r.4 E5.4 A5.6 G#5.2 | G#5.8 r.8 | r.4 E5.4 A5.6 G5.2 | F#5.8 r.4 C5.4 | r.4 C5.4 E5.6 F5.2 | F5.8 r.4 D5.4 | r.4 D5.4 E5.4 A5.4 | G#5.8 r.8""", vel=0.72)
    cl = s.part('clarinet', **rack('clarinet', level=-19.5, pan=-0.05))
    cl.play(8, """F4.4 A4.4 E5.6 D5.2 | B4.8 r.4 D5.4 | E4.4 G4.4 D5.6 C5.2 | A4.8 r.4 C5.4 | D4.4 F4.4 B4.6 A4.2 | G#4.8 r.4 B4.4 | C5.4 B4.2 A4.2 E4.8v | Bb4.4 A4.2 G4.2 C#4.8v""", vel=0.75)
    vb.play(8, "r.8 A5.2 E5.2 D6.4 | r.8 F5.2 A5.2 B5.4 | r.8 G5.2 B5.2 E6.4 | r.8 A5.2 C6.2 E6.4 | r.8 F5.2 A5.2 D6.4 | r.8 F5.2 G#5.2 D6.4 | r.8 E5.2 A5.2 C6.4 | r.8 G5.2 Bb5.2 C#6.4", vel=0.55)
    # build: everything climbs in half steps towards the dominant
    pz = s.part('pizz', **rack('pizz', level=-22))
    pz.comp(0, 8, "....x.......x...", n=3, lo=57, hi=74, vel=0.5, rootless=False)
    pz.comp(8, 8, "x.....x...x.....", n=3, lo=57, hi=74, vel=0.55, rootless=False)
    pz.play(16, "[A4 D5].2' [A4 D5].2' [B4 D5].2' [B4 D5].2' [A4 D5].2' [A4 D5].2' [B4 F5].2' [B4 F5].2' | [A4 E5].2' [A4 E5].2' [C5 E5].2' [C5 E5].2' [A4 E5].2' [A4 E5].2' [C5 A5].2' [C5 A5].2' | [A4 D#5].2' [A4 D#5].2' [B4 F5].2' [B4 F5].2' [A4 D#5].2' [A4 D#5].2' [B4 A5].2' [B4 A5].2' | [G#4 F5].2' [G#4 F5].2' [B4 G#5].2' [B4 G#5].2' [D5 B5].2'! r.6", vel=0.7)
    pz.dyn(16, 20, 0.75, 1.2)
    tr = s.part('tremolo', **rack('tremolo', level=-24.5))
    tr.play(0, "[A3 E4].16 | [G#3 E4].16 | [G3 E4].16 | [F#3 C4].16 | [F3 C4].16 | [F3 D4].16 | [E3 B3 D4].16 | [E3 B3 D4].16", vel=0.42)
    tr.play(16, "[F4 A4 B4].16 | [E4 A4 C5].16 | [F4 A4 D#5].16 | [F4 G#4 B4].10 r.6", vel=0.7)
    tr.dyn(16, 20, 0.6, 1.3)
    hn = s.part('horn', **rack('horn', level=-22.5))
    hn.play(16, "D4.12 E4.4 | E4.12 F4.4 | F4.12 F#4.4 | G#4.10v r.6", vel=0.7)
    gl = s.part('glock', **rack('glock', level=-27.5))
    gl.play(3, "r.12 E6.2' C6.2' | r.48 | r.8 E6.1' B6.1' A6.2' E7.4", vel=0.55)
    gl.play(19, "r.10 {E6.1 G#6.1 B6.1 D7.1 E7.2}", vel=0.6)

    bass = s.part('bass', **rack('upright', level=-20.5))
    bass.play(0, "1.4 r.8 1.1' 1.1' r.2 |" * 7 + "1.4 r.4 5.2' r.2 3.2' <.2'", vel=0.8)
    bass.play(8, "1.6 1.2' 5.4 r.2 <.2 |" * 7 + "1.6 1.2' 5.4 3.2' <.2'", vel=0.8)
    bass.play(16, "1.2' 1.2' 1.2' 1.2' 1.2' 1.2' 1.2' 1.2' |" * 3 + "1.2' 1.2' 1.2' 1.2' 1.2'! r.6", vel=0.85)
    bass.dyn(16, 20, 0.8, 1.15)
    tp = s.part('timpani', **rack('timpani', level=-25))
    tp.play(19, "E2.8% E2.2! r.6", vel=0.7)

    d = s.drums('clock', kit='M:48', levels=dict(k=-24, h=-30, pc=-25.5, s=-27, cy=-31), pans={'wb1': 0.35, 'wb2': 0.25, 'clv': 0.3})
    d.grid(0, 20, wb1="x.......x.......", wb2="....x.......x...")
    d.grid(4, 16, h="..g...g...g...g.")
    d.grid(8, 8, k="x.....o.x.......", rim="....o.......o...", shk="g.g.o.g.g.g.o.g.")
    d.grid(16, 3, k="x...x...x...x...", shk="o.gxo.gxo.gxo.gx")
    d.fill(19, dict(k="x...x...X.......", s="ggggooooX", wb1="x.......", wb2="....x..."))
    d.grid(0, 1, tri1="x...............")
    d.grid(8, 1, tri1="x...............")
    s.master = dict(space='hall', wet=-3)
    return s
