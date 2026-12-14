# Audio: music

The background music: light, melodic, breezy MMO-style BGM, with one leitmotif tying the soundtrack together. Every track is a General MIDI file rendered with the game's SoundFont (FluidR3_GM) by `npm run bake:music` (see `scripts/bakemusic.ts`). A track is an intro that plays once and then a seamless loop; the MIDI marks the loop with `loopStart` / `loopEnd` markers. Tracks run roughly 90 seconds to 3 minutes before they loop. Changing track fades the old one out, then the new one in.

## The leitmotif

The soundtrack is built on one five-note motif, first heard at the start of the main theme (Skyward, in A dorian):

**A – C – D – E (held) – A**, rhythm: eighth, eighth, eighth, dotted quarter, quarter.

It climbs the scale, holds on the fifth, then leaps up to the octave. Written as scale steps from its first note it is **0, 2, 3, 4, 7**, so it fits any key or mode:

| Mode / key | Notes |
|---|---|
| A minor / dorian (Skyward) | A C D E A |
| F major | F A B♭ C F |
| D minor | D F G A D |

**Every area track quotes the motif at least once** where the listener can catch it: as the melody's opening, a reply in another instrument, or a phrase that returns. A track may change it in any of these ways and still count:

- **Key or mode:** major for towns, minor for danger (the scale steps stay 0 2 3 4 7).
- **Tempo and rhythm:** stretched slow or played fast; in 3/4 the first four notes fill one bar (three eighths and a dotted quarter).
- **Gapped:** the held fourth note cut to a rest, so the leap lands on the bar's third beat (Ghost Ballroom).
- **Head only:** the first four notes without the leap, when the phrase carries on.
- **Mirror:** the steps upside down (0, −2, −3, −4, −7), falling instead of rising: for sad, dark or night moods.
- **Sequence:** restated starting on another scale step, climbing the motif higher to build tension.

## Instruments

There's no fixed band: each track picks the 4–6 instruments that suit its place from this palette (FluidR3_GM programs, 0-based GM numbers):

| Role | Instruments |
|---|---|
| Lead | Flute 73, clarinet 71, brass section 61, celesta 8 |
| Harmony / rhythm | Nylon guitar 24, piano 0, harp 46, accordion 21, overdriven guitar 29, pizzicato strings 45 |
| Bed | Warm pad 89, string ensemble 48, choir aahs 52 |
| Bass | Fingered bass 33, acoustic bass 32, cello 42 |
| Drums and percussion | GM drum kit (channel 10), timpani 47 |

The main theme's band (nylon guitar, flute, bass, piano, warm pad and drums) is the soundtrack's home sound; the other tracks lean away from it to set their places apart.

How the parts are written:

- **Lead:** shaped with expression (CC11): each phrase rises and falls, higher notes a little louder, held notes swell then taper, a short breath at the end of each phrase, the final note fades.
- **Bass:** holds the chord's root for the bar (the brisker 4/4 tracks step to the fifth just before the next chord), an octave under the chord, and never below the track's first bass note, so no note sinks out of hearing.
- **Pads and choirs:** a note shared with the next chord is held across the bar line instead of struck again; the others overlap the next chord slightly so the bed never gaps; the swell follows 4-bar phrases; the last chord rings on and fades.
- **Opening:** a sparse first bar (the harmony instrument and the lead alone); the band comes in after.

## Track plan

| Place | Track | Style | Instruments | The motif |
|---|---|---|---|---|
| Title and main theme | Skyward | Driving, A dorian, 112 bpm, 4/4 | Nylon guitar, flute, bass, piano, warm pad, drums | Its source: the flute's opening line, restated in the second half |
| Driftwood Rest (and other quiet towns) | Hearthside | Gentle waltz, F major, 96 bpm, 3/4 | Clarinet, harp, pizzicato strings, accordion, acoustic bass | In major on clarinet; the accordion answers it lower in the middle |
| Saltwick Port (the starting town) | Rising Wind | Upbeat, D major, 100 bpm, 4/4: setting out on the adventure | The main theme's band | Not yet quoted: needs a motif phrase added |
| Fields | Feather Lilt | Breezy, G lydian, 6/8 | The main theme's band | Not yet quoted: needs a motif phrase added |
| Caves and night | Hollow Roost | Slow and sparse, A minor, 66 bpm, no drums | Celesta, cello, choir, harp | Slow, then mirrored (falling) |
| Haunted Mansion | Ghost Ballroom | Playful-spooky waltz, A in D minor, B and C in F major, 156 bpm, 3/4; "boo" bars where the band drops out and a bassoon walks down | Harpsichord, accordion, toy organ (percussive organ 17), glockenspiel, bassoon, pizzicato strings, acoustic bass, string ensemble | Head with its held note cut (D F G, a gap, the leap to D on beat 3), opening A twice; in F major opening B |
| Bosses | Storm Talon | Driving battle, A minor, 152 bpm | Brass, overdriven guitar, strings, timpani, fingered bass, drums | On brass twice, then climbing in sequence through D minor and F |

The track sketches ([`sketches/`](sketches/README.md): listenable `.ogg`s, the MIDI, and the scripts that generate them) are short (15–40 seconds) and each needs writing out to a full intro and loop before it's baked in. A finished track's generator lives in [`tracks/`](tracks/) (Skyward: `tracks/skyward.py`, which writes `assets/music/skyward.mid`).

## Where tracks play

Places point at tracks through one table (`src/musicmap.ts`), so reworking the map only edits the table, and several places may share a track:

- **Title screen:** the main theme (Skyward).
- **A town** plays its own track, or the shared town theme if it has none (for now the placeholder `town`).
- **An area floor** plays its area's track, or the main theme if it has none.
- **A boss floor** plays the boss track while the boss stands; once it's defeated, the floor's own track fades in. Until the boss track exists, boss floors play their area's track.
