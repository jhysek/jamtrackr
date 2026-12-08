# jam.trackr

https://jamtrackr.net

A small, local-first music tracker for making game-jam soundtracks. React, TypeScript, Vite and Web Audio. No account, backend, or sample-service API keys.
I wrote it just for my purposes but I think it's quite nice so I made it public, maybe you'll like it too.

```sh
npm install
npm run dev
```

Open the URL printed by Vite. `npm run build` creates a static `dist/` folder; `npm run preview` serves that build. Serve at the domain root over HTTPS or localhost (opening `index.html` directly does not work).

## Make a soundtrack

1. Click **Start new project** to begin with an empty pattern, or **Open a .trackr file** to continue a saved project.
2. Choose a track and sound; **Enter** toggles preview / note writing. Use **Z–M** and **Q–U** as a piano, then press **Space** to listen.
3. Duplicate patterns and add them to the arrangement to build a full song.
4. Export a pattern or full song to WAV or MP3. Use **WAV + Make it a loop** for a game-engine loop.

For interactive Godot music, choose **GODOT** in Export. The ZIP contains a row-based JSON sequence and only its used samples, including imported sounds. The standalone [TrackrPlayer addon and demo](godot/README.md) play it at a chosen BPM or advance exactly one row per external tick. Optional idle-delay fading silences running samples when ticks stop, then smoothly restores volume when ticks return.

Open the **Help (?)** icon in the header, or **Learn more** in the Godot export explanation, for the complete setup guide, GDScript examples, game export settings, and a **Download addon (.zip)** button. The addon download includes `addons/trackr/`, the offline README, and the sequence format reference. It is generated from the current source files; download your music separately using **Export → GODOT**.

Every pattern has 64 rows. Four rows make a beat; 16 make a bar. In **Preview mode**, hold several keyboard keys at once to try chords; releasing a key ends only that note. Previewing does not write notes. Writing and live recording use one note per track; use multiple tracks to write chords. Increasing to 8/12/16 tracks reveals additional lanes. Reducing the count preserves the hidden notes and mixer settings.

Pick sounds in **Sound library**. The **One / All / Same** switch in each track header controls which notes change. **Same** is the default: it changes only the notes that use the same sound as the selected row. Switching to **All** immediately applies the already selected library sound to the entire column. **One** replaces the selected note. Later library choices keep that rule. The switch also selects that track without losing your chosen sound. Only the current pattern changes. Pitches, volumes, empty rows and OFF markers stay intact; the default for new notes changes too. One Undo restores the edit. Preview buttons only audition sounds. Each track starts in Same mode when opening a project; Mixed sounds indicates a column with multiple instruments.

All pitches are available by default. Scale tones are highlighted; **In-key only** optionally blocks out-of-scale notes (except drums). Older saved projects retain their existing setting.

**Shift+Enter** records into the selected track with a four-beat count-in and nearest-row quantization. Playback changes to pattern mode for recording. **Backspace** clears the current cell/block and moves one row up; **Delete** clears without moving. Arrow keys and Tab navigate, Shift+arrows select, Ctrl/Cmd+C/X/V copy/cut/paste, Ctrl/Cmd+Z and Shift+Z undo/redo. `?` opens all shortcuts.

Toggle **Metronome** beside Record to hear every beat while recording, with a higher click on the first beat of each bar. It can be switched on or off during recording, and the choice autosaves with the project. The four-beat count-in stays on. Clicks are monitoring only and are never added to notes or WAV / MP3 exports.

To fill a drum rhythm quickly, select a note and open the **repeat icon on that row**, beside the SOUND field. Choose **Every 2 rows**, **Every 4 rows** or **Every 8 rows**. Repeat first clears notes below with the same pitch, sample and volume, then copies the selected note down the same track at the new interval, replacing cells at those positions. Switching from every 2 to every 4 rows removes the old off-grid copies. Other rows, earlier notes, tracks and patterns stay intact. One Undo restores the entire edit.

For darker column fills, open the **library icon in a track header** and choose **Dark ritual**, **Suspense**, **Drone**, **Phrygian tension** or **Tritone tension** in the progression selector under Bass, Melody or Atmosphere. Dark ritual and Suspense use the relative minor in Major mode and the tonic minor in Minor mode. Drone holds the same root across all four bars. Phrygian tension alternates the root with a semitone above it; Tritone tension adds a tritone leap. These two are marked **chromatic** and deliberately include notes outside the selected scale, even with In-key only enabled (that switch filters keyboard playing). Try Minor with Atmosphere → Half-bar pulses for a darker starting sound. Changing the scale or progression affects the next fill; insert the fill again to update existing notes.

## Saving and files

Projects and editor position autosave to IndexedDB one second after the last change. The last project is restored on reload. Switching projects flushes the previous save first. Failed saves are shown with Retry and Download project actions. Your last successful database transaction is preserved.

**My projects** lists locally saved projects. **Save file** downloads a portable `.trackr` JSON file including every used sample. Importing a project makes a new local copy. WAV imports include a root-note setting and are stored inside the project. Maximum imported WAV size is 25 MB; maximum imported project size is 64 MB. Project data is validated before replacing the current project.

Browser storage belongs to this browser and origin. Download a project file for backups, sharing, or moving to another browser. Live playback stops when the page is hidden to avoid background timer throttling; reopening resumes editing, not playback.

## Audio and samples

298 local CC0 instruments: the existing 131 starter sounds plus 167 curated WAVs from `samples/game-samples-cc0`. The collection adds chiptune waves, strings, bass, atmosphere, guitar, drums and keys. All WAVs and licenses are bundled under `public/samples/`; the app does not connect to a Google sample host. Samples are fetched from the app only when previewed or used.

The library groups the collection by instrument and articulation, for example Strings → Cello section → Pizzicato, or Guitar → Acoustic guitar. **Guitar** has its own type filter. Search matches instrument names, descriptions and source filenames; narrow searches open matching folders. Single-cycle waves have a Sustain badge; full recorded notes and faded pads remain one-shots.

- Original starter samples can be rebuilt using `python3 scripts/generate-samples.py` (Python standard library only). The 44 available stereo mood instruments, along with retired sounds needed by older projects, can be rebuilt using `node scripts/generate-mood-samples.mjs` (Node built-ins only).
- VCSL and VSCO string recordings and their exact source paths are documented in [public/samples/SOURCES.md](public/samples/SOURCES.md). The edited WAVs are checked in; no download step is needed to run the app.
- **Cyberpunk**, **Strings** and **Atmosphere** filters group the mood instruments. Search also matches descriptions and tags such as `dark`, `industrial`, `drone`, `long`, `wind`, `space`, and `ethereal`.
- Retired Glitch sounds are omitted from the library and filters. Their files remain available so existing saved and portable projects still play correctly.
- **Sustain** sounds keep playing until a new note or OFF. To end a sustained note, select a later row in the same track and click **Insert OFF** in the editor toolbar, or press the backtick key (`). Hold a keyboard key to preview them; the library preview button plays three seconds before releasing. New long pads use gradual attack and release envelopes, and the source loops are periodic or crossfaded to avoid seam clicks.
- Audio is resampled for pitch, so transposition changes duration as in a traditional tracker. Acoustic samples are single-zone starter instruments.
- Playback uses a Web Audio clock with a 100 ms scheduling horizon and an independent visual playhead. A small master compressor provides mix headroom.
- Export uses the same voice / mixer graph in `OfflineAudioContext`, scheduling short batches so editing stays responsive. A background panel shows progress and Cancel; the export uses a snapshot of the song, so later edits do not change the download. Audio level processing and both encoders run in a worker. WAV is stereo 44.1 kHz / 16-bit PCM; MP3 is 192 kbps using the bundled LAME WASM binary. Exports requiring more than 256 MiB of render buffers are rejected before allocation; export a pattern or shorten the song in that case.
- Loop export renders two cycles and extracts the second, including notes wrapping from the first repetition. MP3 encoders / game players may introduce padding; WAV is recommended for seamless looping.

## Curated local game samples

The 167 supplied mono/stereo WAVs are copied unchanged into `public/samples/game-samples-cc0/`, with their source README, CC0 license summary, and individual license texts. The generated catalog is `public/samples/game-samples.json`. Audio is 44.1 kHz / 16-bit PCM; the collection adds about 72.2 MiB to the static build. Source files under `samples/game-samples-cc0/` are ignored by Git; the public copies and catalog are included, so a fresh checkout can run and build without the original source pack or any cloud credentials.

To rebuild from the supplied source directory:

```sh
python3 scripts/prepare-game-samples.py
```

The script reads source provenance from the supplied README, derives duration from each WAV, and preserves SHA-256 checksums. Public filenames replace `#` with `sharp` for compatibility with static hosts; audio bytes and original source metadata stay intact. Single-cycle waveforms loop their complete 600-frame period, with a D2 root note and short attack/release. Recordings use their named pitch; the VSCO string recordings use the verified MIDI mapping in `scripts/vsco-root-notes.json`, and Minilogue notes retain their known original pitches. Full recordings already have faded tails and are not automatically looped.

The old full VSCO / AKWF cloud catalogs are no longer imported or offered by the app. Portable `.trackr` projects that already embed their sounds continue to work without a remote sample host. **Save file** embeds all used local sounds too; the existing 200-sound and 64 MB portable project limits still apply.

## Verification

```sh
npm test
python3 -m unittest discover -s tests -p test_vsco.py
npm run build
npm audit
```

The tests cover all templates, sample integrity and licenses, timing and quantization, note-off and pattern boundaries, mute/solo, import validation, WAV encoding, background export scheduling, cancellation, worker cleanup and audio level processing. Browser verification covers actual WAV/MP3 downloads, keyboard entry, undo/redo and autosave restoration. Safari and Firefox should be checked on their target devices before public release.

Third-party notices are included in [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt). This first version does not include MIDI, plugin hosting or MOD/XM compatibility.
