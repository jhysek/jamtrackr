# TrackrPlayer for Godot 4.5+

A standalone, GDScript-only sample sequencer. The `addons/trackr/` directory is the complete reusable component. Download the addon ZIP from trackr's header **Help (?)** icon or **Learn more** in the Godot export explanation. It contains the player and offline documentation. The repository also includes a demo project and integration tests under `godot/`.

## Export and install

1. In trackr, open **Export**, choose **GODOT**, select **Current pattern** or **Full song**, and download the ZIP.
2. Extract the addon download into your Godot project, or copy the repository's `godot/addons/trackr/` into your project's `addons/` directory. No editor plugin needs enabling.
3. Copy the ZIP into your project, for example `res://music/soundtrack.zip`. You can also extract the ZIP and load its directory or `sequence.json`.
4. Instantiate `TrackrPlayer` or drag `addons/trackr/trackr_player.tscn` into your scene.

Select the node and set **Sequence File** in the Inspector to your trackr ZIP. The node automatically loads it in `_ready()`, so you can call `play()` or `start_external()` directly, without calling `load_sequence()`. Loading does not start playback. Leave the field empty to load a sequence through code instead. Automatic loading reports errors through `load_failed`, just like explicit loading.

Set **BPM** with the Inspector slider (1–960, with higher values up to 10000 entered manually; default 120). Loading a ZIP preserves this tempo. **Playback Mode** selects **Internal** (the player's BPM clock) or **External** (one row per `tick()`) for `play()`. The mode takes effect when playback starts; `start_external()` always starts external playback.

```gdscript
# With Sequence File configured in the Inspector:
func _ready() -> void:
    $TrackrPlayer.play()
```

For loading entirely through code:

```gdscript
var music := TrackrPlayer.new()
add_child(music)
music.load_failed.connect(func(message: String): push_error(message))
if music.load_sequence("res://music/soundtrack.zip") == OK:
    music.play() # Inspector/default BPM and mode; export's loop setting.
```

The export bundles only samples referenced by notes in the selected patterns and audible tracks. Track count, mute and solo are baked into the sequence. Samples are exported once as mono/stereo 44.1 kHz, 16-bit PCM WAVs, with no mix gain or normalization applied to the files. Per-note gain, tuning, attack/release, pan, sample loops, and the song's repeated pattern order remain in the manifest. Built-in and custom samples are included, so playback needs no network connection. Export cancellation, progress and a 256 MiB sample-pack limit are supported.

## Internal BPM

```gdscript
music.playback_mode = TrackrPlayer.PlaybackMode.INTERNAL
music.play(120.0) # Plays row 0 immediately and runs its own clock.
music.set_bpm(90.0) # Preserves the current fractional row phase.
music.loop = true
music.pause()
music.resume()
music.stop() # Ends voices and returns to the beginning.
```

Four rows make a beat. Internally, the player uses elapsed monotonic time rather than accumulating timer errors. Its clock and envelopes use real seconds, independently of `Engine.time_scale`; use BPM or an external clock to change the sequence speed.

## External row clock

```gdscript
music.playback_mode = TrackrPlayer.PlaybackMode.EXTERNAL # Or select External in the Inspector.
music.play() # Arms playback; no row is played yet. start_external() is also available.
my_clock.tick.connect(music.tick)
# The first tick plays row 0. Every following tick plays exactly one more row.
```

The external clock owns tick timing. Change its tick intervals to accelerate or slow down, or stop emitting ticks to hold the current row. No inferred tempo, automatically generated ticks, or timeout-based row advancement is used. The last row occupies a full tick interval: the following tick starts the next pattern, repeats the song, or emits `finished`.

Empty cells retain the active voice. A new note or OFF releases the previous voice on that track. Release tails can overlap the next note. Voices carry across pattern and song-loop boundaries. At a non-looping song's end, sustain loops release and one-shot samples decay naturally. `finished` denotes the end of the sequence, not necessarily the end of all tails.

Clock speed changes note timing, while pitch remains determined by the note and sample root note. This is sample sequencing, with tracker-style resampling for pitch; there is no time stretching of a running sample.

## Automatic fade without ticks

```gdscript
music.idle_timeout = 1.0 # Real seconds from the most recent tick. Default: 0 (disabled).
music.idle_fade_duration = 0.25 # Fade-out length; zero gives an immediate cut after the delay.
music.idle_recovery_duration = 0.03 # Smooth recovery when another tick arrives.
```

The timeout starts with the first external tick, and every subsequent tick resets it. After the delay, this player's entire output fades to silence. Samples keep running, including sustain loops. A returning tick plays the next row and restores output from its current faded level; empty cells keep the same running sample. Track volumes, note gains, other players and the game's audio buses are unaffected. Setting `idle_timeout` back to zero restores output. Internal BPM playback ignores these settings.

Use `pause()` to freeze sample positions, envelopes, row phase and the idle timer together. Ticks received while paused are ignored. `resume()` continues from that state, excluding paused time. To pause an external clock along with music, its owner should stop sending ticks until it resumes.

## Output and signals

```gdscript
music.output_bus = &"Music" # Falls back to Master if the bus does not exist.
music.volume_db = -6.0
music.row_changed.connect(func(order_index: int, pattern_id: String, row: int):
    print(order_index, pattern_id, row))
music.finished.connect(func(): print("Sequence ended"))
```

Each instance owns and disposes its track buses, panners, compressor and output-fade bus. Indices in events and signals start at zero. `playing` remains true during a pause; `paused` reports the pause state. `current_row` is -1 before playback and after `stop()`.

The implementation uses native `AudioStreamPlayer` voices. Starts, fades and envelope updates have scene-frame/audio-buffer granularity, and the Godot compressor/panner differs from Web Audio. This is suitable for ordinary game music, but does not promise sample-accurate rhythm-game timing or bit-identical audio to trackr. A stalled frame may deliver several overdue internal rows in the same frame. External timing follows the arrival of its signals.

## Packaging a game

For ZIP loading, add `*.zip` to **Export → Resources → Filters to export non-resource files/folders**. Loading the ZIP directly avoids relying on raw WAV files remaining present after Godot's import remapping.

For an extracted pack, include `*.json` in that filter and include its WAV resources in the export. The loader uses `ResourceLoader` for imported `res://` WAVs and runtime WAV loading for raw files (including `user://` packs). For extracted WAVs, preserve their sample rate and disable import trimming and normalization. Loop settings from the sequence override WAV import loops. Validate the actual game export on your target platform.

Include the export's `CREDITS.txt` with your game's credits as appropriate for the samples you use. User-imported sounds retain their supplied license metadata.

### Web / HTML5

Web exports can load the music ZIP directly from `res://` using the same API. `ZIPReader` reads the JSON and WAVs into memory; no extraction to disk or access to the user's filesystem is needed. Include `*.zip` in the export preset's non-resource filter, select the Compatibility renderer, and serve the exported game over HTTP(S).

TrackrPlayer selects Stream playback on its audio voices so the panner and compressor work on Web. Godot's default Web Sample mode does not support audio effects. Start playback in response to a click, tap, or key press, for example from your game's Start button, because browsers restrict autoplay. Single-threaded Web exports need no cross-origin isolation headers; enabling threads can improve audio latency but requires cross-origin isolation. See [Godot's Web export guide](https://docs.godotengine.org/en/4.6/tutorials/export/exporting_for_web.html).

## Demo and tests

In the trackr repository, open `godot/project.godot` and run it. Load a ZIP, select internal BPM or external clock, and drag the external rows/second slider down to zero. Set the idle delay to 1 second to test fading. **One tick** stops automatic ticks and advances manually after external playback has been armed. **Pause/Resume** freezes/restores the player. The addon-only download does not include this demo or the integration tests.

From the trackr repository root:

```sh
npm test # Includes exporter tests and generates packs under output/godot/.
npm run test:godot # Requires a Godot 4.5+ executable named godot on PATH.
# Or: GODOT_BIN=/path/to/Godot npm run test:godot
```

The Godot tests exercise Inspector BPM/mode serialization, real ZIP/WAV loading, tuning, loops, note-offs, pattern and song boundaries, matching internal/external row sequences, BPM changes, idle fading/recovery, pause, invalid manifests and audio-bus cleanup. See [FORMAT.md](FORMAT.md) for the sequence contract.
