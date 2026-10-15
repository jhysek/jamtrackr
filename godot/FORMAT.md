# trackr-sequence v1

The ZIP root contains `sequence.json`, a `samples/` directory, `CREDITS.txt`, and a short `README.txt`. ZIP entries use STORE with CRC-32 and UTF-8 names. Paths are relative to the manifest; no network references are needed. The player also accepts the same files extracted to a directory.

```json
{
  "format": "trackr-sequence",
  "version": 1,
  "title": "Example",
  "bpm": 120,
  "rows_per_beat": 4,
  "loop": true,
  "master_gain": 0.65,
  "tracks": [{ "name": "Bass", "volume": 0.7, "pan": 0 }],
  "samples": [{
    "id": "bass",
    "name": "Bass",
    "file": "samples/0000.wav",
    "root_note": 60,
    "gain": 0.8,
    "attack": 0.003,
    "release": 0.012,
    "loop": { "start": 0.1, "end": 0.5 },
    "source": "Example source",
    "license": "CC0"
  }],
  "patterns": [{
    "id": "a",
    "name": "Pattern A",
    "row_count": 64,
    "events": [
      { "row": 0, "track": 0, "op": "note_on", "sample": "bass", "note": 60, "volume": 80 },
      { "row": 8, "track": 0, "op": "note_off" }
    ]
  }],
  "order": ["a", "a"]
}
```

| Field | Meaning |
| --- | --- |
| `version` | Integer format version. Unsupported versions fail loading. |
| `bpm` | Exported song tempo metadata. TrackrPlayer uses its Inspector/code-configured `bpm` for internal playback. |
| `rows_per_beat` | Integer rows per beat; trackr exports 4. |
| `loop` | Initial song-repeat setting, adjustable in the player. |
| `master_gain` | Linear gain before the mix compressor. |
| `tracks` | 1–16 tracks, indexed from zero; linear volume 0–1, pan -1 (left) to +1 (right). |
| `root_note`, `note` | Integer MIDI pitches 0–119; MIDI 60 is C4. Playback-rate ratio is `2 ** ((note - root_note) / 12)`. |
| Sample `gain` | Linear multiplier 0–2, separate from note and track volume. |
| Event `volume` | Linear note volume 0–100, divided by 100 for playback. Zero still triggers/replaces the track's note. |
| `attack`, `release` | Envelope lengths in real seconds, independent of row tempo. |
| Sample `loop` | Optional forward sustain loop in source seconds, start inclusive/end exclusive. Omit for a one-shot. These are not song-repeat boundaries. |
| `patterns` | Unique pattern definitions. `row_count` preserves silent leading/trailing rows; trackr exports 64. |
| `events` | Sparse row/track events. At most one event per cell. Missing cells sustain the current voice. |
| `order` | Pattern IDs in playback order, including repeats. A single-pattern export has one entry. |

Notes have no fixed duration in seconds. They end naturally for one-shots or receive a release on the next note/OFF in their track. Track state carries across pattern occurrences, including the last-to-first transition of a repeated song. The boundary tick after the last row ends or loops the sequence.

Mute/solo and hidden tracks are resolved by the exporter. Unused patterns/samples, metronome clicks, UI state and cloud URLs are not exported. `title`, names, sample source and license are descriptive metadata. Runtime idle-fade and pause settings belong to the player rather than the music file.
