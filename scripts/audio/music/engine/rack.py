"""
Instrument presets: which patch, how it is played, EQ and where it sits. Songs override what they need:

  lead = s.part('lead', **rack('trumpet', level=-19, pan=-0.2))

'start' skips the slow onset recorded in some samples (in sample frames), 'attack' shortens the envelope to match.
"""
FAST = {'attack': -8000}

RACK = {
    # brass
    'trumpet': dict(inst=['M:0:56', ('M:0:61', 0.4)], level=-19.5, rev=-17, pan=-0.12, vib=(38, 0.25), gate=0.88, fx=[('hp', 190), ('pk', 3000, -2, 1), ('hs', 8000, -3), ('drive', 2)]),
    'brass': dict(inst=['M:0:61', ('F:0:56', 0.35), ('M:0:57', 0.4)], level=-20.5, rev=-17, pan=0.1, gate=0.85, gens={'start': 1200, **FAST}, fx=[('hp', 140), ('pk', 380, -2, 0.8), ('pk', 2800, -1.5, 1), ('hs', 7500, -3), ('drive', 2)]),
    'muted': dict(inst='M:0:59', level=-20, rev=-15, pan=-0.2, vib=(48, 0.2), gate=0.9, fx=[('hp', 260), ('pk', 2600, -4, 0.9), ('hs', 6000, -4)]),
    'trombone': dict(inst='M:0:57', level=-22, rev=-18, pan=0.25, shift=-20, gate=0.88, fx=[('hp', 100), ('pk', 350, -2, 0.8), ('hs', 5000, -3)]),
    'horn': dict(inst='M:0:60', level=-22.5, rev=-13, pan=0.25, shift=-30, gate=0.98, vib=(18, 0.4), fx=[('hp', 120), ('pk', 420, -2, 0.8), ('hs', 5000, -2)]),
    'tuba': dict(inst='M:0:58', level=-19, rev=-24, lo=29, shift=-30, gate=0.7, mono=True, human=(4, 0.05), fx=[('hp', 38), ('pk', 700, 2, 0.8), ('hs', 3000, -3), ('drive', 2)]),
    # reeds and pipes
    'tenor': dict(inst='M:0:66', level=-20.5, rev=-17, pan=0.15, vib=(42, 0.22), gate=0.93, fx=[('hp', 140), ('pk', 2500, -2, 1), ('hs', 7000, -3), ('drive', 3)]),
    'alto': dict(inst='M:0:65', level=-20, rev=-16, pan=-0.1, vib=(46, 0.22), gate=0.95, fx=[('hp', 200), ('pk', 2800, -3, 1), ('hs', 7000, -3), ('drive', 2)]),
    'bari': dict(inst='M:0:67', level=-21, rev=-22, pan=0.2, gate=0.7, fx=[('hp', 70), ('hs', 5000, -2), ('drive', 4)]),
    'clarinet': dict(inst='M:0:71', level=-20.5, rev=-15, pan=-0.2, vib=(20, 0.3), gate=0.92, shift=-10, fx=[('hp', 150), ('pk', 1500, -1.5, 0.8), ('hs', 6000, -2)]),
    'flute': dict(inst='M:0:73', level=-20.5, rev=-13, pan=-0.15, vib=(40, 0.25), gate=0.93, gens={'start': 900, **FAST}, fx=[('hp', 230), ('hs', 7000, -2)]),
    'piccolo': dict(inst='M:0:72', level=-23, rev=-13, pan=-0.25, vib=(26, 0.25), gate=0.85, shift=-25, fx=[('hp', 400), ('pk', 3200, -3, 0.8), ('hs', 7000, -3)]),
    'oboe': dict(inst='M:0:68', level=-21, rev=-14, pan=0.15, vib=(36, 0.25), gate=0.95, gens={'start': 2800, **FAST}, fx=[('hp', 200), ('pk', 1300, -2, 0.8), ('pk', 3000, -2, 1)]),
    'bassoon': dict(inst='M:0:70', level=-20.5, rev=-17, pan=0.12, vib=(22, 0.3), gate=0.8, shift=-12, fx=[('hp', 65), ('pk', 500, -1.5, 0.8), ('pk', 1200, 2, 0.9)]),
    'ocarina': dict(inst='M:0:79', level=-21, rev=-13, pan=-0.1, vib=(30, 0.25), gate=0.92, fx=[('hp', 250), ('hs', 6000, -2)]),
    # strings
    'violin': dict(inst='M:0:40', level=-20, rev=-14, pan=-0.2, vib=(44, 0.2), gate=0.97, gens={'start': 7000, **FAST}, fx=[('hp', 200), ('pk', 2600, -2.5, 0.9), ('hs', 6500, -4)]),
    'strings': dict(inst=['M:0:48', ('F:0:48', 0.5)], level=-23, rev=-13, shift=-55, gate=1.0, fx=[('hp', 180), ('pk', 2600, -2.5, 0.8), ('hs', 7000, -3)]),
    'strings_hi': dict(inst=['M:20:48', ('M:0:48', 0.6)], level=-21.5, rev=-13, pan=-0.15, shift=-20, gate=0.98, gens={'start': 3000, **FAST}, vib=(16, 0.3), fx=[('hp', 230), ('pk', 2800, -3, 0.8), ('hs', 7000, -4)]),
    'spiccato': dict(inst=['M:0:48', ('F:0:48', 0.6)], level=-22.5, rev=-16, gate=0.5, gens={'start': 2800, 'attack': -8000, 'release': -1800}, fx=[('hp', 130), ('pk', 2400, -1, 0.8), ('hs', 7500, -2)]),
    'celli': dict(inst='M:40:48', level=-22, rev=-15, pan=0.25, shift=-20, gate=0.98, gens={'start': 1600, **FAST}, fx=[('hp', 60), ('pk', 320, -2, 0.8), ('hs', 5000, -2)]),
    'pizz': dict(inst=['M:0:45', ('M:20:45', 0.5)], level=-22, rev=-14, pan=-0.2, shift=-14, gate=0.8, fx=[('hp', 110), ('pk', 1400, 2, 0.8), ('hs', 6000, -2)]),
    'tremolo': dict(inst='M:0:44', level=-25, rev=-12, gate=1.0, gens=FAST, fx=[('hp', 180), ('pk', 2600, -2, 0.8), ('hs', 6500, -3)]),
    'harp': dict(inst='M:0:46', level=-24, rev=-12, pan=-0.35, gate=1.6, fx=[('hp', 130), ('hs', 6000, -1)]),
    # basses
    'upright': dict(inst='M:0:32', lo=28, level=-20, rev=-30, mono=True, human=(4, 0.06), gate=0.88, fx=[('hp', 36), ('ls', 62, -3), ('pk', 105, 1.5, 0.8), ('pk', 260, -1, 0.9), ('pk', 1100, 4, 0.8), ('hs', 4500, -2), ('comp', 2, 3, 0.012, 0.14), ('drive', 1)]),
    'fingered': dict(inst='M:0:33', lo=28, level=-19, rev=None, mono=True, human=(3, 0.05), gate=0.86, fx=[('hp', 36), ('pk', 95, 1.5, 0.9), ('pk', 280, -1.5, 0.9), ('pk', 900, 3, 0.8), ('hs', 4000, -4), ('comp', 2, 4, 0.01, 0.12), ('drive', 3)]),
    'picked': dict(inst='M:0:34', lo=28, level=-19, rev=None, mono=True, human=(3, 0.05), gate=0.85, shift=-6, fx=[('hp', 38), ('pk', 95, 1.5, 0.9), ('pk', 1200, 2, 0.8), ('hs', 4500, -4), ('comp', 2, 4, 0.01, 0.12), ('drive', 5)]),
    'slap': dict(inst='M:0:36', lo=31, level=-19, rev=None, mono=True, human=(3, 0.05), fx=[('hp', 38), ('pk', 95, 2, 0.9), ('pk', 800, 2, 0.8), ('hs', 4500, -5), ('comp', 2, 4, 0.01, 0.12), ('drive', 3)]),
    'bowed_bass': dict(inst='M:50:48', lo=28, level=-22, rev=-20, mono=True, gate=0.96, shift=-20, gens={'start': 1500, **FAST}, fx=[('hp', 34), ('pk', 700, 2, 0.8), ('hs', 3500, -3), ('drive', 2)]),
    # keys
    'piano': dict(inst='M:0:0', level=-22, rev=-19, gate=0.9, width=0.8, fx=[('hp', 90), ('pk', 300, -2, 0.8), ('pk', 2500, 1, 0.8)]),
    'honky': dict(inst='M:0:3', level=-22, rev=-20, gate=0.8, width=0.7, fx=[('hp', 140), ('pk', 320, -2, 0.8), ('hs', 6000, -2)]),
    'rhodes': dict(inst='M:0:4', level=-23, rev=-17, pan=0.1, gate=0.95, fx=[('hp', 110), ('chorus', 0.7, 1.6, 8, 0.4), ('drive', 2), ('hs', 5000, -2)]),
    'clav': dict(inst='M:0:7', level=-25.5, rev=-26, pan=-0.45, gate=0.6, human=(4, 0.08), fx=[('hp', 260), ('wah', 500, 2300, 2.6), ('hs', 6000, -3), ('drive', 3)]),
    'harpsichord': dict(inst='M:0:6', level=-23, rev=-15, pan=-0.25, gate=0.9, fx=[('hp', 170), ('pk', 3200, -4, 0.8), ('hs', 7000, -5)]),
    'celesta': dict(inst='M:0:8', level=-24, rev=-12, pan=0.3, gate=1.4, fx=[('hp', 260), ('hs', 7000, -2)]),
    'glock': dict(inst='M:0:9', level=-27, rev=-12, pan=0.35, gate=1.5, fx=[('hp', 500), ('hs', 6000, -4)]),
    'vibes': dict(inst='M:0:11', level=-22.5, rev=-14, pan=0.25, gate=1.3, fx=[('hp', 180), ('tremolo', 5.2, 0.25, 1.0)]),
    'marimba': dict(inst='M:0:12', level=-21.5, rev=-16, pan=-0.2, gate=1.2, fx=[('hp', 100), ('pk', 1800, 1.5, 0.8)]),
    'xylo': dict(inst='M:0:13', level=-22, rev=-16, pan=-0.15, gate=1.0, fx=[('hp', 300), ('pk', 3500, -3, 0.8), ('hs', 7000, -4)]),
    'bells': dict(inst='M:0:14', level=-25, rev=-11, pan=-0.2, gate=2.5, fx=[('hp', 160), ('hs', 5000, -3)]),
    'steel': dict(inst='M:0:114', level=-20.5, rev=-15, pan=-0.12, gate=1.1, fx=[('hp', 180), ('pk', 1500, -1.5, 0.9), ('pk', 3200, -2, 0.9)]),
    'kalimba': dict(inst='M:0:108', level=-23, rev=-14, pan=0.3, gate=1.4, fx=[('hp', 160)]),
    'organ': dict(inst='M:0:17', level=-23, rev=-18, pan=0.35, gate=0.8, fx=[('hp', 240), ('chorus', 5.8, 0.35, 5, 0.5), ('drive', 5), ('hs', 5000, -4)]),
    'organ_pad': dict(inst='M:0:16', level=-30, rev=-14, pan=0.2, fx=[('hp', 280), ('chorus', 0.8, 1.8, 7, 0.5), ('hs', 3500, -6)]),
    'rock_organ': dict(inst='M:0:18', level=-23, rev=-17, pan=0.3, gate=0.85, fx=[('hp', 200), ('drive', 7), ('chorus', 6.1, 0.4, 5, 0.5), ('hs', 4500, -4)]),
    'church': dict(inst='M:0:19', level=-26, rev=-10, gate=0.98, fx=[('hp', 90), ('hs', 5000, -4)]),
    'accordion': dict(inst='M:0:21', level=-21.5, rev=-17, pan=0.2, gate=0.92, shift=-15, fx=[('hp', 200), ('pk', 2600, -3, 0.8), ('hs', 6500, -4)]),
    'harmonica': dict(inst='M:0:22', level=-21, rev=-14, pan=0.2, vib=(45, 0.2), gate=0.95, shift=-15, fx=[('hp', 250), ('pk', 2600, -3, 0.8), ('hs', 6000, -4)]),
    # guitars
    'nylon': dict(inst='M:0:24', level=-23.5, rev=-19, pan=0.35, gate=1.0, human=(5, 0.09), fx=[('hp', 130), ('pk', 250, -2, 0.8), ('hs', 6000, -1)]),
    'acoustic': dict(inst='M:0:25', level=-25, rev=-20, pan=0.4, gate=0.9, human=(4, 0.09), fx=[('hp', 180), ('pk', 280, -3, 0.8), ('pk', 3200, -1, 0.8)]),
    'jazz_guitar': dict(inst='M:0:26', level=-22, rev=-18, pan=0.25, gate=0.95, human=(5, 0.08), fx=[('hp', 110), ('drive', 2), ('hs', 4000, -4)]),
    'clean': dict(inst='M:0:27', level=-23, rev=-18, pan=0.35, gate=0.95, fx=[('hp', 150), ('chorus', 0.6, 1.6, 8, 0.4), ('hs', 6000, -2)]),
    'funk': dict(inst='M:8:28', level=-27, rev=-24, pan=0.5, gate=0.45, human=(4, 0.08), fx=[('hp', 320), ('phaser', 0.35), ('pk', 2500, -2, 0.8), ('hs', 6500, -4)]),
    'twang': dict(inst='M:0:27', level=-19.5, rev=-8, space='spring', pan=-0.1, gate=0.95, vib=(26, 0.25), fx=[('hp', 130), ('pk', 280, -2, 0.8), ('pk', 1900, 3, 0.7), ('drive', 7), ('hs', 5500, -4)]),
    'crunch': dict(inst='M:0:27', level=-23, rev=-22, pan=0.45, gate=0.85, human=(3, 0.05), fx=[('amp', 22, 4300, 95)]),
    'chug': dict(inst='M:0:28', level=-23, rev=-26, pan=0.45, gate=0.7, human=(3, 0.05), fx=[('amp', 24, 4000, 90)]),
    'banjo': dict(inst='M:0:105', level=-24, rev=-20, pan=0.4, gate=1.1, human=(4, 0.08), fx=[('hp', 220), ('pk', 2800, -3, 0.8), ('hs', 6500, -4)]),
    'uke': dict(inst='M:8:24', level=-24, rev=-19, pan=0.4, gate=0.8, human=(4, 0.08), fx=[('hp', 220), ('hs', 7000, -2)]),
    'mandolin': dict(inst='M:16:25', level=-24, rev=-16, pan=-0.35, gate=1.0, fx=[('hp', 230), ('pk', 3000, -2, 0.8)]),
    # voices and orchestra colour
    'choir': dict(inst='M:0:52', level=-24, rev=-10, shift=-60, gate=1.0, gens={'start': 1500, **FAST}, fx=[('hp', 160), ('pk', 700, -1.5, 0.8), ('hs', 6000, -3)]),
    'oohs': dict(inst='M:0:53', level=-24, rev=-12, pan=-0.15, shift=-50, gate=0.98, fx=[('hp', 200), ('hs', 5000, -2)]),
    'timpani': dict(inst='M:0:47', level=-23, rev=-13, pan=0.2, gate=1.2, fx=[('hp', 45), ('pk', 300, -2, 0.8)]),
    # our own synths
    'syn_bass': dict(voice='bass', opts={}, lo=31, level=-18.5, rev=None, mono=True, human=(1, 0.04), gate=0.85, fx=[('hp', 34), ('pk', 300, -2, 0.9), ('drive', 4)]),
    'syn_pad': dict(voice='super', opts=dict(voices=6, detune=14, a=0.35, d=1.0, s=0.85, r=0.9, cut=1500, env=900, fd=1.2), level=-26, rev=-10, human=(0, 0.03), fx=[('hp', 180), ('chorus', 0.4, 2.4, 10, 0.4)]),
    'syn_lead': dict(line=dict(osc='saw', glide=0.045, attack=0.006, release=0.07, vibrato=(5.6, 16, 0.22), filter=(900, 6500, 0.9)), level=-19.5, rev=-14, human=(2, 0.04), gate=0.95, fx=[('hp', 180), ('pk', 2900, -2, 0.9)]),
    'syn_super': dict(voice='super', opts=dict(voices=7, detune=18, a=0.004, d=0.35, s=0.75, r=0.12, cut=4200, env=3500, fd=0.25), level=-20, rev=-15, human=(1, 0.04), gate=0.9, fx=[('hp', 190), ('pk', 2900, -2.5, 0.8)]),
    'syn_arp': dict(voice='pluck', opts={}, level=-24, rev=-15, human=(1, 0.05), gate=0.8, fx=[('hp', 220)]),
    'syn_stab': dict(voice='stab', opts={}, level=-23, rev=-16, human=(1, 0.05), gate=0.7, fx=[('hp', 200)]),
    'syn_bell': dict(voice='fm', opts=dict(ratio=3.5, index=1.8, idecay=0.3), level=-24, rev=-11, human=(2, 0.05), gate=1.0, fx=[('hp', 260)]),
    'hit': dict(inst='M:0:55', level=-23, rev=-14, gate=0.9, fx=[('hp', 90), ('hs', 6500, -3)]),
}


def rack(name, **over):
    return {**RACK[name], **over}
