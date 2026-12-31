"""Sneaky: tip-toeing in C minor over a bass line that sinks by semitones. Bassoon asks, clarinet answers, fingers snap."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('sneaky', 100, 20, swing16=0.60)
    s.kbps = 88
    s.chords(0, 'Cm | CmM7/B | Cm7/Bb | Cm6/A | Ab7 | G7#5 | Cm6 | G7b9')
    s.chords(8, 'Fm7 | Fm6 | Cm7 | Cm6 | D9 | Dm7b5 | G7 | G7b9')
    s.chords(16, 'Cm | CmM7/B | Cm7/Bb Am7b5 | Ab7 G7b9')

    bn = s.part('bassoon', **rack('bassoon', level=-18.5, pan=0.1))
    bn.play(0, """
      r.2 G3.1 C4.1 Eb4.2' D4.1 Eb4.1 G4.2' r.2 F#4.2 G4.2' | r.2 G3.1 B3.1 Eb4.2' D4.1 Eb4.1 B3.2' r.6 |
      r.2 G3.1 Bb3.1 Eb4.2' D4.1 Eb4.1 G4.2' r.2 A4.2 Bb4.2' | A4.3 G4.1 Eb4.2' C4.2' r.8 |
      r.2 C4.1 Eb4.1 Gb4.2' F4.1 Gb4.1 Ab4.2' r.2 Gb4.2 Eb4.2' | r.2 B3.1 D#4.1 F4.2' E4.1 F4.1 G4.2' r.2 F4.2 D#4.2' |
      C4.2' r.1 B3.1 C4.2' Eb4.2' D4.1 C4.1 B3.1 C4.1 G3.2' r.2 | Ab3.2 G3.2' r.12""", vel=0.85)
    bn.play(16, """r.2 G3.1 C4.1 Eb4.2' D4.1 Eb4.1 G4.2' r.2 F#4.2 G4.2' | r.2 G3.1 B3.1 Eb4.2' D4.1 Eb4.1 B3.2' r.6 |
      r.2 G3.1 Bb3.1 Eb4.2' D4.1 Eb4.1 G4.2' r.2 Eb4.2 C4.2' | Gb4.2' Eb4.2' C4.2' r.2 Ab3.1 G3.1 F#3.1 G3.1 r.4""", vel=0.85)
    cl = s.part('clarinet', **rack('clarinet', level=-19, pan=-0.2))
    cl.play(1, "r.10 G5.1 F#5.1 G5.2' r.2 | r.16 | r.10 Eb5.1 D5.1 C5.2' A4.2' | r.16 | r.8 r.2 D#5.1 E5.1 F5.2' r.2 | r.16 | r.8 D5.1 F5.1 Ab5.1 B5.1 D6.2' r.2", vel=0.75)
    cl.play(8, """
      C5.6^ Ab4.2 F4.4 Ab4.2 C5.2 | D5.6 C5.2 Ab4.4 F4.4 | G4.2 Bb4.2 Eb5.4 D5.2 Eb5.2 G5.4 | A5.3 G5.1 Eb5.4 C5.4 r.4 |
      F#4.2 A4.2 C5.4 E5.2 D5.2 C5.2 A4.2 | Ab4.2 C5.2 F5.4 Ab5.4 F5.4 | G5.4 F5.2 D5.2 B4.4 D5.2 F5.2 | Ab5.2' G5.2' F#5.2' F5.2' r.2 D5.2' B4.2' G4.2'""", vel=0.8)
    cl.play(17, "r.10 G5.1 F#5.1 G5.2' r.2 | r.16 | r.8 r.2 D5.1 F5.1 Ab5.2' G5.2'", vel=0.75)
    ce = s.part('celesta', **rack('celesta', level=-24.5))
    ce.play(6, "r.8 C6.1' G6.1' F6.2 C7.4 | r.16 | r.4 Ab6.1' G6.1' F6.2' r.8 | r.4 Ab6.1' G6.1' F6.2' r.8 | r.4 Bb6.1' G6.1' Eb6.2' r.8 | r.4 A6.1' G6.1' Eb6.2' r.8", vel=0.65)

    pz = s.part('pizz', **rack('pizz', level=-21.5, pan=0.3))
    pz.comp(0, 8, "....x.....x.x...", n=3, lo=60, hi=76, vel=0.62)
    pz.comp(8, 7, "..x...x...x...x.", n=3, lo=60, hi=77, vel=0.62)
    pz.play(15, "[F4 Ab4 B4].2' r.6 [F4 Ab4 B4].2' r.6", vel=0.7)
    pz.comp(16, 3, "....x.....x.x...", n=3, lo=60, hi=76, vel=0.62)
    pz.play(19, "[C4 Eb4 Gb4].2' r.6 [B3 F4 Ab4].2' r.2 [B4 F5 Ab5].1'! [B4 F5 Ab5].1' r.2", vel=0.75)
    vb = s.part('vibes', **rack('vibes', level=-25.5, pan=-0.35))
    vb.comp(0, 8, "x---------------", n=3, lo=62, hi=79, vel=0.5)
    vb.comp(16, 4, "x---------------", n=3, lo=62, hi=79, vel=0.5)
    tr = s.part('tremolo', **rack('tremolo', level=-27))
    tr.play(8, "[Ab4 C5].16 | [Ab4 D5].16 | [G4 Eb5].16 | [A4 Eb5].16 | [A4 F#5].16 | [Ab4 F5].16 | [B4 F5].16 | [B4 F5].8 r.8", vel=0.6)
    tr.dyn(12, 16, 0.7, 1.4)
    gt = s.part('guitar', **rack('jazz_guitar', level=-25.5, pan=0.45))
    gt.comp(0, 8, "............g.x.", n=3, lo=55, hi=70, vel=0.6, gate=0.5)

    bass = s.part('bass', **rack('upright', level=-18.5))
    tip = "1.2' r.2 5.2' r.2 1.2' r.2 5.2' <.2' |"
    bass.play(0, "1.2' r.2 5.2' r.2 1.2' r.2 5.2' 8.2' |" * 6 + "1.2' r.2 5.2' r.2 1.2' 3.2' 5.2' <.2' | 1.2' r.2 3.2' r.2 5.2' 7.2' 3.2' <.2'", vel=0.85)
    walk = "1.4 3.4 5.4 <.4 |"
    bass.play(8, walk * 3 + "1.4 3.4 5.2 6.2 <.4 |" + walk * 2 + "1.4 3.4 5.4 7.4 | 1.2' r.6 1.2' r.2 3.2' 5.2'", vel=0.82)
    bass.play(16, "1.2' r.2 5.2' r.2 1.2' r.2 5.2' 8.2' |" * 2 + "1.2' r.2 5.2' r.2 1.2' r.2 3.2' <.2' | 1.2' r.2 5.2' <.2' 1.2' r.2 3.2' 5.2'", vel=0.85)

    d = s.drums('kit', kit='M:40', voices={'clap': 'snap'}, levels=dict(k=-25, s=-23.5, h=-31, cy=-32), rev=dict(s=-14), mix={'clap': 1.4})
    d.grid(0, 8, clap="....x.......x...", h="..o...o...o...og", k="o.......o.......")
    d.grid(8, 8, clap="....x.......x...", ride="x...x.ox..o.x.ox", p="....x.......x...", s="g.gog.gog.gog.go", k="o.......o.......")
    d.grid(16, 4, clap="....x.......x...", h="..o...o...o...og", k="o.......o.......")
    d.fill(15, dict(clap="....x.......x...", s="........o.g.o.g."))
    p = s.drums('perc', levels=dict(pc=-28.5))
    p.grid(0, 8, wb1="..........x.....", wb2="..............x.")
    p.grid(7, 1, tri1="........x.......")
    p.grid(16, 4, wb1="..........x.....", wb2="..............x.")
    s.master = dict(space='room', wet=2)
    return s
