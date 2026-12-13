"""Storm Talon, the boss theme: the full track behind assets/music/storm-talon.mid.

The sketch (../sketches/e-storm-talon) written out to an intro and a loop, for
a driving battle in A minor: brass lead, overdriven guitar, string ensemble,
timpani, fingered bass and the rock kit.

    intro  4 bars  guitar and drums, then bass and timpani, then strings,
                   a timpani roll and a snare run into A      (plays once)
    -- loopStart --
    A      8 bars  the leitmotif on brass, twice (the sketch's opening)
    B      8 bars  the motif climbing in sequence: from D, from F, from G,
                   and home through E
    C      8 bars  breakdown: no drums or guitar, string eighths under the
                   brass playing the motif mirrored, drums building back in
    D      8 bars  half time: the brass climbs in long notes over ringing
                   guitar chords
    A2     8 bars  the motif twice again, strings doubling the brass
    B2     8 bars  the sequence again
    T      4 bars  turnaround: the motif's head, falling to E, into A
    -- loopEnd --

Every section is built from 4-bar phrases that start on a downbeat with a
crash, so wherever the boss falls the music's fade-out (src/music.ts) leaves
a phrase, not a half-played note.

Run from the repo root: python3 specs/audio/tracks/storm-talon.py
then npm run bake:music -- storm-talon
"""
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'sketches'))

from compose import PPQ, ticks, track, triad  # noqa: E402
from variants import MINOR, Song, bass_root, motif  # noqa: E402

# 394000 us per beat (~152.3 bpm): a bar is exactly 591 render blocks of
# 128 samples at 48 kHz, so the loop points land on block edges (no click)
TEMPO_US = 394_000
BPB = 4
OUT = os.path.join(HERE, '..', '..', '..', 'assets', 'music', 'storm-talon.mid')

Am, Dm, Em = (57, 'min'), (50, 'min'), (52, 'min')
F, G, C, E = (53, 'maj'), (55, 'maj'), (48, 'maj'), (52, 'maj')

A = 69  # the motif's home: A4, on brass
LO = A - 12

# each section: its chords, one per bar, and how the band plays it
SECTIONS = [
    ('intro', [Am, Am, F, E], 'intro'),
    ('A', [Am, F, G, Em, Am, F, G, E], 'drive'),
    ('B', [Dm, Am, F, E, G, C, F, E], 'drive'),
    ('C', [Am, Am, F, F, Dm, Dm, E, E], 'break'),
    ('D', [F, G, Am, Am, F, G, E, E], 'half'),
    ('A2', [Am, F, G, Em, Am, F, G, E], 'drive'),
    ('B2', [Dm, Am, F, E, G, C, F, E], 'drive'),
    ('T', [Am, F, Dm, E], 'drive'),
]
LOOP_FROM = 'A'

# A: the sketch's opening, the motif twice
A_LEAD = (motif(A, MINOR) + [(77, 1.5), (76, .5), (72, 1), (74, 1)]
          + [(79, 2), (77, 1), (74, 1)] + [(76, 3.5), (None, .5)]
          + motif(A, MINOR) + [(84, 1.5), (83, .5), (81, 1), (77, 1)]
          + [(79, 1), (83, 1), (86, 1), (83, 1)] + [(80, 3.5), (None, .5)])
# B: the motif in sequence, each time from higher: D, F, then G
B_LEAD = (motif(LO, MINOR, start_step=3) + [(72, 1.5), (71, .5), (69, 2)]   # D F G A D
          + motif(LO, MINOR, start_step=5) + [(83, 2), (80, 2)]           # F A B C F
          + motif(LO, MINOR, start_step=6) + [(76, 1.5), (74, .5), (72, 2)]  # G B C D G
          + [(72, 1), (74, 1), (77, 2)] + [(76, 3.5), (None, .5)])
# C: the motif mirrored (falling), stretched to two bars, from A then from D
C_LEAD = (motif(A, MINOR, invert=True, stretch=2)                          # A F E D A
          + [(60, 2), (65, 2), (64, 3.5), (None, .5)]
          + motif(LO, MINOR, start_step=10, invert=True, stretch=2)        # D B A G D
          + [(64, 2), (68, 2), (71, 3.5), (None, .5)])
# D: the climb in long notes, up to the A above and back down to E
D_LEAD = ([(72, 4)] + [(74, 4)] + [(76, 2), (79, 2)] + [(81, 3.5), (None, .5)]
          + [(77, 2), (76, 2)] + [(74, 2), (71, 2)] + [(68, 4)] + [(71, 3.5), (None, .5)])
# T: the motif's head, held, then falling to E
T_LEAD = ([(69, .5), (72, .5), (74, .5), (76, 2.5)] + [(77, 4)]
          + [(74, 1), (72, 1), (71, 2)] + [(68, 3.5), (None, .5)])
LEADS = {'A': A_LEAD, 'B': B_LEAD, 'C': C_LEAD, 'D': D_LEAD, 'A2': A_LEAD, 'B2': B_LEAD, 'T': T_LEAD}

BRASS, GTR, STR, TIMP, BASS, DUB, DR = 0, 1, 2, 3, 4, 5, 9


class Track(Song):
    def write(self, path, loop_start, loop_end):
        meta = [(0, b'\xFF\x51\x03' + struct.pack('>I', TEMPO_US)[1:])]
        for t, name in ((loop_start, b'loopStart'), (loop_end, b'loopEnd')):
            meta.append((ticks(t), b'\xFF\x06' + bytes([len(name)]) + name))
        chunks = [track(meta)] + [track(ev) for _, ev in sorted(self.tracks.items())]
        with open(path, 'wb') as f:
            f.write(b'MThd' + struct.pack('>IHHH', 6, 1, len(chunks), PPQ) + b''.join(chunks))


def build(out=OUT):
    s = Track(60_000_000 / TEMPO_US, BPB)
    s.part(BRASS, 61, 104, 50)  # brass section
    s.part(GTR, 29, 74, 30)     # overdriven guitar
    s.part(STR, 48, 82, 70)     # string ensemble
    s.part(TIMP, 47, 100, 60)   # timpani
    s.part(BASS, 33, 100, 30)   # fingered bass
    s.part(DUB, 48, 70, 70)     # strings doubling the brass in A2
    s.part(DR, 0, 96, 30)       # drums

    # the bar list: (section, bar within it, chord, style, its last bar?)
    bars = [(name, i, ch, style, i == len(chords) - 1)
            for name, chords, style in SECTIONS for i, ch in enumerate(chords)]
    start_of = {}
    for b, (name, *_) in enumerate(bars):
        start_of.setdefault(name, b)
    total = len(bars) * BPB
    loop_start = start_of[LOOP_FROM] * BPB

    floor = bass_root(SECTIONS[0][1][0][0], 0)
    for b, (_, i, (root, q), style, last) in enumerate(bars):
        t0 = b * BPB
        r = bass_root(root, floor)
        guitar(s, style, i, r, t0)
        bass(s, style, i, r, t0)
        strings(s, style, i, triad(root, q), t0)
        timpani(s, style, i, r, t0)
        drums(s, style, i, t0, last)

    s.swell(STR, 0, total, 4 * BPB, 80, 112)
    for name, notes in LEADS.items():
        s.lead(BRASS, start_of[name] * BPB, notes, base=86, final_fade=False)
    s.lead(DUB, start_of['A2'] * BPB, [(None if n is None else n - 12, d) for n, d in A_LEAD],
           base=70, final_fade=False)
    s.write(out, loop_start, total)
    return loop_start, total


def guitar(s, style, i, r, t0):
    """Palm-muted power-chord eighths, an accent on 1 and the "and"s of 2
    and 3; ringing chords in half time; resting in the breakdown until its
    last two bars, where the chugs creep back in."""
    power = [r + 12, r + 19, r + 24]
    if style == 'intro' or style == 'drive' or (style == 'break' and i >= 6):
        soft = .6 + .05 * i if style == 'break' else 1
        for k in range(8):
            acc = k in (0, 3, 5)
            for n in (power if acc else power[:2]):
                s.note(GTR, t0 + k * .5, .45 if acc else .25, n, (96 if acc else 70) * soft)
    elif style == 'half':
        for at, d in ((0, 2.4), (2.5, 1.4)):
            for n in power:
                s.note(GTR, t0 + at, d, n, 92 if at == 0 else 80)


def bass(s, style, i, r, t0):
    """Eighths on the root with the guitar; held roots in the breakdown and
    half time (in half time, a step to the fifth before the next chord)."""
    if style == 'intro' and i == 0:
        return  # guitar and drums alone
    if style == 'break':
        s.note(BASS, t0, BPB - .05, r, 88)
    elif style == 'half':
        s.note(BASS, t0, BPB - .55, r, 96)
        s.note(BASS, t0 + BPB - .5, .45, r + 7, 80)
    else:
        for k in range(8):
            s.note(BASS, t0 + k * .5, .4, r, 98 if k in (0, 3, 5) else 80)


def strings(s, style, i, tones, t0):
    """The chord held for the bar an octave up, with the root on top; in the
    breakdown, the chord in driving eighths instead."""
    if style == 'intro' and i < 2:
        return
    voicing = [n + 12 for n in tones] + [tones[0] + 24]
    if style == 'break':
        for k in range(8):
            for n in voicing[:3]:
                s.note(STR, t0 + k * .5, .4, n, 74 if k % 2 else 86)
        return
    for n in voicing:
        s.note(STR, t0, BPB, n, 76)


def timpani(s, style, i, r, t0):
    """On each downbeat (every other bar in the breakdown), with a roll into
    each 4-bar phrase."""
    if style == 'intro' and i == 0:
        return
    if style != 'break' or i % 2 == 0:
        s.note(TIMP, t0, 1, r + 12, 96)
    if i % 4 == 3:
        for k in range(8):
            s.note(TIMP, t0 + 2 + k * .25, .25, r + 12, 60 + k * 6)


def drums(s, style, i, t0, last):
    """GM: 36 kick, 38 snare, 42 closed hat, 49 crash, 51 ride. A crash on
    each phrase's downbeat, a snare run into each section."""
    n = s.note
    if style == 'break':
        if i == 6:  # the build: kicks on the beats
            for k in range(4):
                n(DR, t0 + k, .2, 36, 70 + k * 6)
        if i == 7:  # a snare roll into D
            n(DR, t0, .2, 36, 90)
            for k in range(12):
                n(DR, t0 + 1 + k * .25, .2, 38, 50 + k * 5)
        return
    if style != 'intro' and i % 4 == 0:
        n(DR, t0, 2, 49, 96)
    if style == 'half':  # kick 1 and the "and" of 2, snare on 3, ride quarters
        n(DR, t0, .2, 36, 100)
        n(DR, t0 + 1.5, .2, 36, 84)
        n(DR, t0 + 2, .2, 38, 96)
        for k in range(4):
            n(DR, t0 + k, .1, 51, 70 if k % 2 else 84)
    else:  # the sketch's drive: kick 1, 2.5, 3, 3.5; snare 2 and 4; ride eighths
        for k in (0, 1.5, 2, 2.5):
            n(DR, t0 + k, .2, 36, 100)
        if not (style == 'intro' and i == 0):
            n(DR, t0 + 1, .2, 38, 96)
            if not last:
                n(DR, t0 + 3, .2, 38, 100)
        for k in range(8):
            n(DR, t0 + k * .5, .1, 42 if style == 'intro' else 51, 70 if k % 2 else 84)
    if last:  # into the next section
        for k in range(4):
            n(DR, t0 + 3 + k * .25, .2, 38, 70 + k * 8)


if __name__ == '__main__':
    a, b = build()
    sec = TEMPO_US / 1e6
    print(f'wrote {os.path.normpath(OUT)}: intro to {a * sec:.1f}s, then the loop to {b * sec:.1f}s')
