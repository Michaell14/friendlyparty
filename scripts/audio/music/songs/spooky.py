"""Spooky: a haunted waltz in D minor. Harpsichord theme, theremin over a circle of fifths, a Neapolitan scare in the middle."""
from engine.rack import rack
from engine.score import Song


def compose():
    s = Song('spooky', 96, 28, meter=3)
    s.kbps = 88
    s.chords(0, 'Dm | Gm6 | Dm | A7b9 | Dm | Bb7 | Em7b5:2 A7:1 | Dm')
    s.chords(8, 'Gm | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7 | Dm | D7')
    s.chords(16, 'Ebmaj7 | Ebmaj7 | Dm | Dm | C#dim7 | C#dim7 | Em7b5 | A7b9')
    s.chords(24, 'Dm | Bb7 | Em7b5:2 A7:1 | Dm')

    th = "D5.2 F5.2 A5.2 G#5.2 A5.4 | Bb5.4 G5.2 E5.2 D5.4 | F5.2 E5.2 F5.2 A5.2 D6.4 | C#6.4 Bb5.2 G5.2 E5.4 | D5.2 F5.2 A5.2 G#5.2 A5.4 | D6.4 Ab5.2 F5.2 D5.4 | E5.2 G5.2 Bb5.2 D6.2 C#6.4 |"
    hc = s.part('harpsichord', **rack('harpsichord', level=-19.5, pan=-0.2))
    hc.play(0, th + "D6.6 r.6", vel=0.82)
    hc.play(24, "D5.2 F5.2 A5.2 G#5.2 A5.4 | D6.4 Ab5.2 F5.2 D5.4 | E5.2 G5.2 Bb5.2 D6.2 C#6.4 | D5.2' A5.2' G5.2 D6.6", vel=0.85)
    ce = s.part('celesta', **rack('celesta', level=-25))
    ce.play(4, "D6.2 F6.2 A6.2 G#6.2 A6.4 | D7.4 Ab6.2 F6.2 D6.4 | E6.2 G6.2 Bb6.2 D7.2 C#7.4 | D7.6 r.6", vel=0.55)
    lh = s.part('harpsichord_low', **rack('harpsichord', level=-24.5, pan=0.25))
    lh.arp(8, 16, [0, 1, 2, 3, 2, 1], step=2, n=4, lo=50, hi=68, vel=0.6, accents=[1, .7, .8, .7, .8, .7])

    tm = s.part('theremin', line=dict(osc='theremin', glide=0.13, attack=0.09, release=0.16, vibrato=(5.8, 42, 0.25), drift=0.05), level=-18.5, rev=-9, pan=0.05, human=(8, 0.05), gate=1.0, delay=(4, 0.3, -18), fx=[('hp', 200), ('hs', 5000, -3)])
    tm.play(8, """
      D5.4 Bb5.6 A5.2 | G5.8 E5.4 | C5.4 A5.6 G5.2 | F5.8 D5.4 | Bb4.4 G5.6 F5.2 | E5.6 F5.2 E5.2 C#5.2 | D5.8 F5.4 | F#5.8 A5.4 |
      Bb5.8v G5.4 | D6.6v C6.2 Bb5.4 | A5.8v F5.4 | D5.10v r.2 | E5.4 G5.4 Bb5.4 | C#6.8v Bb5.4 | G5.6 F5.2 E5.4 | C#5.4 E5.4 G5.4""", vel=0.8)
    tm.play(24, "A5.12v | F5.8 D5.4 | E5.8 C#5.4 | D5.8v r.4", vel=0.6)
    ch = s.part('choir', **rack('oohs', level=-24.5))
    ch.play(16, "[G4 Bb4 D5].12 | [G4 Bb4 D5].12 | [F4 A4 D5].12 | [F4 A4 D5].12 | [G4 Bb4 C#5].12 | [G4 Bb4 E5].12 | [G4 Bb4 D5].12 | [G4 Bb4 C#5].8 r.4", vel=0.7)
    ch.play(0, "D4.12 | D4.12 | D4.12 | C#4.12 | D4.12 | D4.12 | E4.12 | D4.6 r.6", vel=0.4)
    org = s.part('church', **rack('church', level=-26))
    org.pad(16, 8, n=4, lo=48, hi=67, vel=0.7, rootless=False)
    st = s.part('strings', **rack('pizz', level=-22.5, pan=0.2))
    st.comp(0, 16, "....x...x...", n=3, lo=57, hi=74, vel=0.62, rootless=False)
    st.comp(16, 8, "x...x...x...", n=3, lo=57, hi=74, vel=0.55, rootless=False)
    st.comp(24, 4, "....x...x...", n=3, lo=57, hi=74, vel=0.62, rootless=False)
    tr = s.part('tremolo', **rack('tremolo', level=-26.5))
    tr.play(20, "[E4 Bb4].12 | [G4 C#5].12 | [Bb4 E5].12 | [C#5 G5].8 r.4", vel=0.7)
    tr.dyn(20, 24, 0.6, 1.4)
    xy = s.part('bones', **rack('xylo', level=-24.5, pan=0.35))
    xy.play(3, "r.8 A5.1 Bb5.1 A5.1 G5.1 | r.36 | r.6 D6.2' A5.2' D5.2'", vel=0.7)
    xy.play(27, "r.6 A5.1 G#5.1 A5.1 F5.1 E5.1 C#5.1", vel=0.7)
    bl = s.part('bell', **rack('bells', level=-25))
    bl.play(0, "D4.12", vel=0.7)
    bl.play(16, "Eb4.12 | r.12 | D4.12 | r.12 | C#4.12", vel=0.8)

    bass = s.part('bass', **rack('bowed_bass', inst=['M:50:45', ('M:0:32', 0.8)], level=-19, gate=0.9, gens={}, shift=-14))
    bass.play(0, "1.4 r.8 | 1.4 r.8 | 1.4 r.8 | 1.4 r.4 <.4 | 1.4 r.8 | 1.4 r.8 | 1.4 r.4 1.4 | 1.4 5.4 _5.4", vel=0.85)
    bass.play(8, "1.4 r.4 5.4 | 1.4 r.4 5.4 | 1.4 r.4 5.4 | 1.4 r.4 5.4 | 1.4 r.4 5.4 | 1.4 r.4 3.4 | 1.4 r.4 5.4 | 1.4 r.4 <.4", vel=0.82)
    bass.play(16, "1.4 5.4 8.4 | 1.4 5.4 <.4 | 1.4 5.4 8.4 | 1.4 5.4 <.4 | 1.4 3.4 5.4 | 1.4 3.4 5.4 | 1.4 3.4 5.4 | 1.4 3.4 5.4", vel=0.85)
    bass.play(24, "1.4 r.8 | 1.4 r.8 | 1.4 r.4 1.4 | 1.4 r.4 _5.4", vel=0.85)
    tp = s.part('timpani', **rack('timpani', level=-25))
    tp.play(15, "D3.8% D3.4 | Eb3.4! r.8", vel=0.7)
    tp.play(23, "A2.12% | D3.4! r.8", vel=0.7)

    d = s.drums('kit', kit='M:40', voices={'whi': ('rise', {'sec': 4.5, 'lo': 300, 'hi': 1600}), 'chk': 'sf'}, levels=dict(k=-27, s=-27, h=-32, cy=-31, pc=-29))
    d.grid(0, 16, s="....o...o.g.", tri1="x...........")
    d.grid(16, 8, k="x...........", s="....o...o.g.", tamb="....g...g...")
    d.grid(24, 4, s="....o...o.g.", tri1="x...........")
    d.grid(16, 1, cr="x...........", whi="X...........")
    d.grid(7, 1, cast="......x.xxx.")
    d.grid(11, 1, vibra="x...........")
    d.grid(19, 1, cast="....x.x.xxx.")
    s.master = dict(space='big', wet=-5)
    return s
