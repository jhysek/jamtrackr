# Bundled sample sources

All built-in audio is CC0-1.0. See CC0-LICENSE.txt.

60 original starter sounds are reproducible with `scripts/generate-samples.py`; 56 additional stereo mood sounds with `scripts/generate-mood-samples.mjs`. They are dedicated to the public domain under CC0-1.0.

Eight VCSL samples by Versilian Studios and contributors, retrieved from https://github.com/sgossner/VCSL at commit c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e. Edited using `scripts/prepare-vcsl.py`: converted to mono / 16-bit PCM, leading silence trimmed, capped at six seconds, peak-balanced to 70%, short edge fades. No pitch changes.

- `piano.wav`: `Chordophones/Zithers/Grand Piano, Steinway B/NoSus/JHPiano_NoSus_Close_C4_vl3_rr1.wav`
- `harp.wav`: `Chordophones/Composite Chordophones/Concert Harp/KSHarp_C5_mf1.wav`
- `marimba.wav`: `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_C4_med_01.wav`
- `glockenspiel.wav`: `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_C5_01.wav`
- `kalimba.wav`: `Idiophones/Plucked Idiophones/Kalimba, Kenya/Mbira6_Normal_MainSpirit_B3_k3_vl3_rr2.wav`
- `recorder.wav`: `Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/Staccato/AltRecorder_Stac_C5_rr1_Main.wav`
- `acoustic-snare.wav`: `Membranophones/Struck Membranophones/Legacy Snares/OldSnare/snare_mf1.wav`
- `acoustic-kick.wav`: `Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_hit_mf1.wav`

## Natural strings

Eight recordings from VSCO 2 Community Edition, by Versilian Studios and contributors. Source: https://github.com/sgossner/VSCO-2-CE at commit 440300901dfe9275fd84e0b7763af1f8443ae62e. CC0 license confirmed at https://versilian-studios.com/vsco-community/. Prepared with `scripts/prepare-strings.py`: preserve the original channel image and pitch, convert to 16-bit PCM, trim leading silence, peak-balance to 68%, add a 200 ms crossfade loop to sustained articulations. Pizzicato remains a one-shot.

- `strings-violin-solo.wav`: `Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_C4_p.wav`
- `strings-violin-ensemble.wav`: `Strings/Violin Section/susVib/VlnEns_susVib_C4_v1.wav`
- `strings-viola-ensemble.wav`: `Strings/Viola Section/susvib/ViolaEns_susvib_C4_v1_1.wav`
- `strings-cello-ensemble.wav`: `Strings/Cello Section/susvib/susvib_C3_v1_1.wav`
- `strings-violin-tremolo.wav`: `Strings/Solo Violin/Trem/LLVln_trem_C4_v1_rr1.wav`
- `strings-cello-tremolo.wav`: `Strings/Cello Section/trem/trem_C3_v1_1.wav`
- `strings-violin-pizz.wav`: `Strings/Solo Violin/Pizz/LLVln_Pizz_C4_p_RR1.wav`
- `strings-contrabass.wav`: `Strings/Solo Contrabass/SusNV/BKCtbss_SusNV_C1_v1_rr1.wav`

## Korg Minilogue

Twelve recordings by Spring Spring, released CC0 on OpenGameArt: https://opengameart.org/content/korg-minilogue-sounds. Prepared with `scripts/prepare-korg.py`: 32-bit float stereo converted to 16-bit PCM, leading silence and noisy tails trimmed, peak-balanced to 68%. `korgpwm.wav` keeps a crossfaded loop from the steady pulse. Original pitch is stored as each sound's root note. Drums and the noise slice use C4.

- `korg-square.wav`: `korg square.wav`, C3
- `korg-triangle.wav`: `korg triangle.wav`, C4
- `korg-vibrato.wav`: `korg vibrations.wav`, C5
- `korg-blip.wav`: `korg.wav`, C4
- `korg-stab.wav`: `korg_2.wav`, C4
- `korg-pwm-pluck.wav`: `korgpwm_2.wav`, C3
- `korg-snarl.wav`: `korgsnarl1.wav`, A5
- `korg-pwm.wav`: `korgpwm.wav`, C3, looped
- `korg-kick.wav`: `korgkick.wav`
- `korg-hat.wav`: `korghat.wav`
- `korg-taiko.wav`: `korgtaiko.wav`
- `korg-slice.wav`: `slice.wav`

## Curated Game Samples CC0

167 WAVs from the supplied `samples/game-samples-cc0/` collection, bundled locally in [game-samples-cc0/](game-samples-cc0/). All source audio is copied byte-for-byte. Reproduce the copies and metadata with `python3 scripts/prepare-game-samples.py`.

- Chiptune: 34
- Strings: 34
- Bass: 20
- Atmosphere: 14
- Guitar: 12
- Drums: 22
- Keys: 31

Sources include Adventure Kid Waveforms, Versilian VCSL / VSCO 2 Community Edition, Karoryfer Ergo / Sneakybass / Shinyguitar / Gogodze Phu Vol II, and Spring Spring's Korg Minilogue Sounds. Source file paths are preserved in every instrument's metadata. See the supplied [source README](game-samples-cc0/README.md), [CC0 license summary](game-samples-cc0/LICENSES.md), and individual texts in [licenses/](game-samples-cc0/licenses/).

The collection is 44.1 kHz, 16-bit PCM. Single-cycle `_wave` WAVs contain a 600-frame period (approximately D2) and loop the whole file. Other WAVs are trimmed/faded recordings and retain their natural ending. The catalog uses verified VSCO MIDI roots where its filenames use a different octave convention.

The former full VSCO and AKWF cloud collections are no longer part of the app's sample library.
