"""Ghost Ballroom, the Haunted Mansion's waltz: the full track behind
assets/music/ghost-ballroom.mid (#1290).

A playful-spooky waltz in 3/4, 156 bpm, on one minor/major pair: A in
D minor, B and C in its relative F major. No intro: the loop is the whole
track, A B A C, and C's last bar leads back into A.

    A  16 bars  D minor, harpsichord. The motif with its held note cut
                (D F G, a gap, the leap to D on the bar's third beat),
                answered; the "da-da-da" bar (three struck notes, each with a
                harpsichord note under it); "boo" bars, where the band drops
                out after the downbeat and the bassoon answers, walking down
                a semitone at a time and holding its last note. A second
                harpsichord voice holds one note per bar under the tune.
    B  16 bars  F major, accordion. The motif in major, then the same plan
                as A; its last four bars lean into D minor, ending home on F.
    C  16 bars  F major, toy organ (percussive organ) over glockenspiel
                broken chords. A long note and a two-note pickup, climbing a
                step each time, then falling; ends on F with a boo bar whose
                bassoon walk leads back into A.

The band: oom-pah-pah on pizzicato strings (bass on the downbeat, the chord
on 2 and 3), acoustic bass, a string bed swelling over 4-bar phrases.

The tunes breathe through their writing, not their timing: long-short
figures, notes tied over the bar line, pickups, small turns, and a two-bar
slow-down (three two-beat notes) before each cadence. Timing is exact; each
note's loudness varies a little.

Run from the repo root: python3 specs/audio/tracks/ghost-ballroom.py
then npm run bake:music -- ghost-ballroom
"""
import math
import os
import random
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'sketches'))

from compose import PPQ, ticks, track, triad  # noqa: E402
from variants import Song, bass_root  # noqa: E402

# 384000 us per beat (156.25 bpm): a bar is exactly 432 render blocks of
# 128 samples at 48 kHz, so the loop points land on block edges (no click)
TEMPO_US = 384_000
BPB = 3
OUT = os.path.join(HERE, '..', '..', '..', 'assets', 'music', 'ghost-ballroom.mid')

PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def mel(text):
    """'d5/1 f#4/.5 bb4/1.5 r/1' -> [(midi, beats), ...] (r is a rest)."""
    out = []
    for tok in text.split():
        name, dur = tok.split('/')
        if name == 'r':
            out.append((None, float(dur)))
            continue
        pc = PC[name[0]] + {'#': 1, 'b': -1}.get(name[1], 0) if len(name) > 2 else PC[name[0]]
        out.append((12 * (int(name[-1]) + 1) + pc, float(dur)))
    return out


def chord(name):
    """'Dm' / 'Bb' -> (root in octave 3, quality)."""
    q = 'min' if name.endswith('m') else 'maj'
    letter = (name[:-1] if q == 'min' else name).lower()
    pc = PC[letter[0]] + {'#': 1, 'b': -1}.get(letter[1:], 0)
    return 48 + pc % 12, q


# channel, GM program, volume, reverb
HARPSI, BASSOON, ACCORDION, ORGAN, GLOCK = 0, 1, 2, 3, 4
OOM, BASS, PAD = 5, 6, 7
PARTS = [
    (HARPSI, 6, 100, 50),      # harpsichord: A's tune and the voice under it
    (BASSOON, 70, 112, 40),    # bassoon: the boo answer
    (ACCORDION, 21, 92, 50),   # accordion: B's tune
    (ORGAN, 17, 84, 60),       # percussive organ, the toy organ: C's tune
    (GLOCK, 9, 90, 70),        # glockenspiel: C's broken chords
    (OOM, 45, 92, 50),         # pizzicato strings: the pah-pahs
    (BASS, 32, 100, 30),       # acoustic bass
    (PAD, 48, 58, 80),         # string ensemble: the bed
]

# A: D minor, the harpsichord an octave under the other leads. The motif; a
# dotted fall; a held E with a pickup; the answer. Da-da-da; a turn; a dotted
# lean; boo. The motif again; the dotted fall a step higher; up to the high
# D; the slow-down (G, F tied over the bar, E); the cadence; boo.
A_NOTES = mel(
    'd4/.5 f4/.5 g4/.5 r/.5 d5/1  c5/.75 bb4/.25 a4/1 f4/1  e4/2 c#4/.5 d4/.5  e4/1 a3/1 r/1  '
    'f4/.5 r/.5 f4/.5 r/.5 a4/.5 r/.5  d5/1 c#5/.25 d5/.25 c5/.5 bb4/1  bb4/1.5 a4/.5 g4/1  e4/1 r/2  '
    'd4/.5 f4/.5 g4/.5 r/.5 d5/1  e5/.75 d5/.25 c5/1 a4/1  bb4/1.5 a4/.5 bb4/.5 d5/.5  d5/2 bb4/1  '
    'g4/2 f4/2 e4/2  a4/1 g4/.5 e4/.5 c#4/1  d4/1 r/2')
A_CHORDS = 'Dm Dm A A Dm Dm Gm A  Dm Dm Bb Gm Gm A A Dm'

# B: F major. The motif in major; a dotted fall landing long; the same a step
# higher; da-da-da in major; a turn; a slow-down onto C. Again; then a dip
# into D minor, a lead toward home, E rising to F.
B_NOTES = mel(
    'f4/.5 a4/.5 bb4/.5 r/.5 f5/1  e5/.75 d5/.25 c5/2  g4/.5 bb4/.5 c5/.5 r/.5 g5/1  g5/.75 f5/.25 e5/2  '
    'd5/.5 r/.5 d5/.5 r/.5 f5/.5 r/.5  a5/1 bb5/.25 a5/.25 g5/.5 f5/1  e5/2 d5/2 c5/2  '
    'f4/.5 a4/.5 bb4/.5 r/.5 f5/1  e5/.75 d5/.25 c5/2  g4/.5 bb4/.5 c5/.5 r/.5 g5/1  g5/.75 f5/.25 e5/2  '
    'a5/1.5 g5/.5 f5/1  g5/2 f5/.5 e5/.5  g5/2 e5/1  f5/2 r/1')
B_CHORDS = 'F F C C Bb F C C  F F C C Dm Gm C F'

# C: F major over the glockenspiel. A long note and a two-note pickup,
# climbing a step each time; then falling the same way; again; then D minor,
# and a slow-down (D, C over the bar, E) up to F.
C_RISE = 'c5/2 a4/.5 c5/.5  d5/2 bb4/.5 d5/.5  e5/1.5 d5/.5 e5/.5 g5/.5  f5/2 r/1  '
C_NOTES = mel(
    C_RISE + 'f5/2 e5/.5 d5/.5  d5/2 c5/.5 bb4/.5  a4/1 g4/1 bb4/1  c5/2 r/.5 c5/.5  '
    + C_RISE + 'f5/2 d5/.5 f5/.5  d5/2 c5/2 e5/2  f5/1 r/2')
C_CHORDS = 'F Bb C F Dm Bb F C  F Bb C F Dm Gm C F'

DA_DA_DA = 4  # A's fifth bar (counting from 0): the three struck notes
SECTIONS = {
    'A': dict(lead=HARPSI, notes=A_NOTES, chords=A_CHORDS, boo=[7, 15], harmony=True),
    'B': dict(lead=ACCORDION, notes=B_NOTES, chords=B_CHORDS, boo=[]),
    'C': dict(lead=ORGAN, notes=C_NOTES, chords=C_CHORDS, boo=[15], arp=True),
}
ORDER = ['A', 'B', 'A', 'C']

# the bassoon's answer in a boo bar: (beat, semitones from the bar's root,
# length, velocity): two eighths and the last note held to the bar's end
WALK = [(1, 0, .5, 96), (1.5, -1, .5, 92), (2, -2, 1, 98)]
WALK_FLOOR = 43  # G2: the walk starts an octave up if the root is lower

GOOD = (3, 4, 8, 9)  # thirds and sixths below the tune
CLASH = (1, 2, 10, 11)  # seconds and sevenths against the tune
HARMONY_BELOW = (3, 21)  # the second voice sits this many semitones under the tune
HARMONY_VEL, HIT_VEL = 62, 70
LOUDNESS = 9  # each note plays up to this much softer or louder


class Track(Song):
    def __init__(self):
        super().__init__(60_000_000 / TEMPO_US, BPB)
        self.rng = random.Random('ghost-ballroom')

    def note(self, ch, t, dur, n, v):
        super().note(ch, t, dur, n, v + self.rng.uniform(-LOUDNESS, LOUDNESS))

    def write(self, path, loop_start, loop_end):
        meta = [(0, b'\xFF\x51\x03' + struct.pack('>I', TEMPO_US)[1:])]
        for t, name in ((loop_start, b'loopStart'), (loop_end, b'loopEnd')):
            meta.append((ticks(t), b'\xFF\x06' + bytes([len(name)]) + name))
        chunks = [track(meta)] + [track(ev) for _, ev in sorted(self.tracks.items())]
        with open(path, 'wb') as f:
            f.write(b'MThd' + struct.pack('>IHHH', 6, 1, len(chunks), PPQ) + b''.join(chunks))


def harmonize(s, t, notes, chords, boo):
    """A second harpsichord voice under the tune: one chord tone held through
    each bar, a third or sixth (or failing that a fifth) below the bar's
    first note, clashing with as few of the bar's other notes as it can and
    moving as little as it can; held on when the next bar's note is the
    same. In the da-da-da bar it strikes a short note under each hit
    instead. In a boo bar it sounds only on the downbeat."""
    lo, hi = HARMONY_BELOW
    starts, at = [], 0.0
    for n, d in notes:
        starts.append((at, n, d))
        at += d

    def pick(n, tones, around, prev):
        cands = [p for p in range(n - hi, n - lo + 1) if p % 12 in tones and (n - p) % 12 in GOOD + (7,)]
        if not cands:
            return None
        clashes = lambda p: sum((m - p) % 12 in CLASH for m in around)
        home = prev if prev else n - (lo + hi) // 2  # the first note starts mid-range
        return min(cands, key=lambda p: (clashes(p), (n - p) % 12 not in GOOD, abs(p - home)))

    prev, held = None, None

    def flush():
        if held:
            s.note(HARPSI, t + held[0], held[2], held[1], HARMONY_VEL)

    for bar, name in enumerate(chords):
        t0 = bar * BPB
        tones = {x % 12 for x in triad(*chord(name))}
        in_bar = [(st, n, d) for st, n, d in starts if t0 - 1e-9 <= st < t0 + BPB - 1e-9 and n is not None]
        if not in_bar:
            continue
        if bar == DA_DA_DA:
            flush()
            held = None
            for st, n, d in in_bar:
                p = pick(n, tones, [n], prev)
                if p is not None:
                    s.note(HARPSI, t + st, d * .9, p, HIT_VEL)
                    prev = p
            continue
        p = pick(in_bar[0][1], tones, [n for _, n, _ in in_bar], prev)
        if p is None:
            continue
        length = 1 if bar in boo else BPB
        if held and held[1] == p and held[0] + held[2] == t0:
            held[2] += length  # the same note again: keep holding it
        else:
            flush()
            held = [t0, p, length]
        prev = p
    flush()


def glock_eighths(s, t0, tones):
    """A broken chord two octaves up, in eighths: up and back down."""
    notes = tones + [tones[0] + 12]
    for k, tone in enumerate([0, 1, 2, 3, 2, 1]):
        s.note(GLOCK, t0 + k * .5, .45, notes[tone] + 24, 44)


def build(out=OUT):
    s = Track()
    for part in PARTS:
        s.part(*part)

    t = 0
    plan = []  # (start beat, chord, bar in section, boo?, glock?)
    for name in ORDER:
        sec = SECTIONS[name]
        names = sec['chords'].split()
        notes = sec['notes']
        assert sum(d for _, d in notes) == len(names) * BPB, f'{name}: tune and chords differ in length'
        s.lead(sec['lead'], t, notes, base=82, final_fade=False)
        if sec.get('harmony'):
            harmonize(s, t, notes, names, sec['boo'])
        for i, c in enumerate(names):
            plan.append((t + i * BPB, chord(c), i, i in sec['boo'], sec.get('arp', False)))
        t += len(names) * BPB
    total = t

    floor = bass_root(plan[0][1][0], 0)
    for t0, (root, q), i, boo, arp in plan:
        tones = triad(root, q)
        r = bass_root(root, floor)
        # oom-pah-pah: the bass on the downbeat, the chord on 2 and 3
        s.note(BASS, t0, .9 if boo else 1.4, r, 96)
        if boo:  # the band drops out: only the tune, and the bassoon's answer
            base = r
            while base < WALK_FLOOR:
                base += 12
            for at, interval, dur, vel in WALK:
                s.note(BASSOON, t0 + at, dur, base + interval, vel)
            continue
        if arp:
            glock_eighths(s, t0, tones)
        if i % 2:
            s.note(BASS, t0 + 2, .9, r + 7, 70)
        for beat in (1, 2):
            for n in tones:
                s.note(OOM, t0 + beat, .5, n + 12, 72 if beat == 1 else 62)
        for n in tones:
            s.note(PAD, t0, BPB + .2, n + 12, 70)

    k = 0.0
    while k < total:  # the bed swells over 4-bar phrases
        u = (k % (4 * BPB)) / (4 * BPB)
        s.cc(PAD, k, 11, 70 + 30 * math.sin(math.pi * u))
        k += .25
    s.write(out, 0, total)
    return total


if __name__ == '__main__':
    total = build()
    print(f'wrote {os.path.normpath(OUT)}: a {total * TEMPO_US / 1e6:.1f}s loop')
