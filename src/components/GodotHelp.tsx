import { useState } from 'react';
import { ArrowLeft, ArrowDownToLine, CircleHelp, Layers2, Loader2 } from 'lucide-react';
import { download } from '../audio/export';
import { godotAddon } from '../lib/godot-addon';
import { Modal } from './Modal';

const sections = [
  ['setup', 'Get started'], ['playback', 'Playback'], ['external', 'External clock'],
  ['fade', 'Idle fade'], ['api', 'Controls & signals'], ['shipping', 'Ship your game'],
] as const;

export function GodotHelp({ onClose, fromExport = false }: { onClose: () => void; fromExport?: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const downloadAddon = async () => {
    setDownloading(true); setError('');
    try { download(await godotAddon(), 'trackr-godot-addon.zip', 'application/zip'); }
    catch { setError('The addon could not be downloaded. Please try again.'); }
    finally { setDownloading(false); }
  };

  return <Modal title="Your soundtrack, in Godot." subtitle="Install TrackrPlayer, export your music, and connect it to your game." wide onClose={onClose}>
    <article className="godot-help">
      <div className="godot-download">
        <span className="godot-addon-icon"><Layers2 size={25}/></span>
        <div><span className="eyebrow">GODOT 4.5+ · GDSCRIPT</span><h3>TrackrPlayer addon</h3><p>Player + offline documentation. No editor plugin to enable.</p></div>
        <button className="button primary" disabled={downloading} onClick={()=>void downloadAddon()}>{downloading?<Loader2 size={16} className="spin"/>:<ArrowDownToLine size={16}/>}Download addon (.zip)</button>
      </div>
      {error&&<p className="godot-download-error" role="alert">{error}</p>}
      <nav className="godot-help-nav" aria-label="Godot guide sections">{sections.map(([id, label])=><button key={id} onClick={()=>document.getElementById(`godot-${id}`)?.scrollIntoView({ block:'start' })}>{label}</button>)}</nav>

      <section id="godot-setup">
        <h3><span>01</span>From tracker to game</h3>
        <ol className="godot-steps">
          <li><strong>Install the addon.</strong> Extract the addon ZIP into your Godot project so the player is at <code>res://addons/trackr/trackr_player.tscn</code>. Keep the included scripts and UID files together.</li>
          <li><strong>Export your music.</strong> In jam.trackr, open <b>Export → GODOT</b>, choose <b>Current pattern</b> or <b>Full song</b>, set <b>Make it a loop</b>, and download the music ZIP. Copy it into your project, for example <code>res://music/soundtrack.zip</code>.</li>
          <li><strong>Add the player to your scene.</strong> Drag <code>addons/trackr/trackr_player.tscn</code> into the scene. Select TrackrPlayer and set <b>Sequence File</b> in the Inspector to your music ZIP.</li>
          <li><strong>Set your tempo and play.</strong> Set <b>Playback Mode → Internal</b> and <b>BPM</b> in the Inspector, then call <code>play()</code> from the parent scene:</li>
        </ol>
        <pre><code>{`func _ready() -> void:
    $TrackrPlayer.play()`}</code></pre>
        <p>Sequence File loads automatically when the node becomes ready; it does not start playback. The player defaults to <b>120 BPM</b> and keeps its Inspector tempo when loading a song. Set BPM to your trackr project’s tempo to match its speed.</p>
        <div className="godot-callout"><CircleHelp size={17}/><p>The addon ZIP installs the player. Each music ZIP contains <code>sequence.json</code>, its used WAV samples, and credits. Download both to get started. Built-in and imported sounds are included in the music ZIP, so your game can play offline.</p></div>
      </section>

      <section id="godot-playback">
        <h3><span>02</span>Playback & loading through code</h3>
        <p>Keep Sequence File empty to load music yourself. Add the player to the scene tree before loading:</p>
        <pre><code>{`var music := TrackrPlayer.new()

func _ready() -> void:
    add_child(music)
    music.load_failed.connect(func(message: String):
        push_error(message))
    if music.load_sequence("res://music/soundtrack.zip") == OK:
        music.play(120.0)

func slow_down() -> void:
    music.set_bpm(90.0)`}</code></pre>
        <p><code>load_sequence()</code> accepts a ZIP, an extracted directory, or <code>sequence.json</code> and returns a Godot Error code. A failed load preserves the previously loaded sequence. A successful load stops playback and applies the export’s loop setting; set <code>music.loop = true</code> or <code>false</code> after loading to override it.</p>
        <p><b>Timing:</b> 4 rows = 1 beat; 64 rows = 4 bars in 4/4. BPM changes affect note timing, while pitch follows the note and sample root. Playback uses real seconds and runs independently of <code>Engine.time_scale</code>.</p>
        <p>Mute, solo, active track count, mixer settings, note volumes, OFF markers, and arrangement order are baked into the export. Empty rows keep a voice running; a new note or OFF releases it. Sustained notes can carry across pattern and song-loop boundaries.</p>
      </section>

      <section id="godot-external">
        <h3><span>03</span>One row per external tick</h3>
        <p>Use a game event, a custom signal, or a Timer to advance the sequence. For this example, add a <b>Timer</b> node alongside TrackrPlayer in your scene. Select <b>Playback Mode → External</b> and call <code>play()</code>, or call <code>start_external()</code> directly:</p>
        <pre><code>{`@onready var music: TrackrPlayer = $TrackrPlayer

func _ready() -> void:
    music.start_external()
    $Timer.timeout.connect(music.tick)
    $Timer.wait_time = 60.0 / 120.0 / 4.0
    $Timer.start()

func advance_one_row() -> void:
    music.tick()`}</code></pre>
        <p>The first tick plays row 0. Every following tick advances exactly one row. At 120 BPM, send 8 ticks per second (one every 0.125 seconds). Change the interval to change speed. <code>start_external()</code> only arms playback; it waits for the first tick.</p>
        <p>When ticks stop, the row holds and samples keep running. The player never generates missing ticks. The tick after the last row starts the next pattern, loops the song, or emits <code>finished</code>. Connect your own clock’s signal to <code>music.tick</code> in place of the Timer for game-driven music.</p>
      </section>

      <section id="godot-fade">
        <h3><span>04</span>Fade out when ticks stop</h3>
        <p>Optional idle fading applies only to external playback. Set these properties in the Inspector or through code:</p>
        <pre><code>{`music.idle_timeout = 1.0            # Seconds since the last tick
music.idle_fade_duration = 0.25     # Fade to silence
music.idle_recovery_duration = 0.03 # Fade back on the next tick`}</code></pre>
        <p>The timeout starts on the first tick and resets on each tick. Samples keep running while output fades; returning ticks advance the next row and restore the volume smoothly. Other players and audio buses are unaffected. The default <code>idle_timeout = 0.0</code> disables this feature.</p>
        <p><code>pause()</code> freezes sample positions, envelopes, row timing, and the idle timer. Ticks received while paused are ignored. Stop your external clock while paused if you need it to stay synchronized, then call <code>resume()</code> and restart the clock.</p>
      </section>

      <section id="godot-api">
        <h3><span>05</span>Controls, output & signals</h3>
        <pre><code>{`music.pause()
music.resume()
music.stop() # Ends voices and returns to the beginning

music.output_bus = &"Music" # Create this bus in Godot’s Audio panel
music.volume_db = -6.0

music.row_changed.connect(
    func(order_index: int, pattern_id: String, row: int):
        print(order_index, pattern_id, row))
music.finished.connect(func(): print("Sequence ended"))
music.load_failed.connect(func(message: String): push_error(message))`}</code></pre>
        <p><code>output_bus</code> falls back to Master if the named bus does not exist. Each player manages its own voices and mixer buses. Freeing the node cleans them up.</p>
        <p>Read <code>playing</code>, <code>paused</code>, <code>current_row</code>, and <code>current_order</code> for state. Indices start at zero; <code>current_row</code> is −1 before playback and after stop. <code>playing</code> stays true while paused. For a non-looping song, <code>finished</code> marks the sequence end; release tails may still be audible.</p>
      </section>

      <section id="godot-shipping">
        <h3><span>06</span>Ship your game</h3>
        <ul>
          <li><b>Using a music ZIP:</b> in Godot, go to <b>Project → Export → Resources → Filters to export non-resource files/folders</b> and add <code>*.zip</code>. This includes the music pack in the exported game.</li>
          <li><b>Using an extracted pack:</b> add <code>*.json</code> to the same filter and include its WAV resources. Preserve sample rate and disable WAV import trimming and normalization. The sequence supplies the loop settings. ZIP loading is the simplest setup.</li>
          <li><b>Credits:</b> the music ZIP includes <code>CREDITS.txt</code> with the source and license of each sample. Include credits as required by the sounds you use, especially your own imported samples.</li>
          <li><b>Test the exported build:</b> verify music loading and playback on your target platform. Godot voices use frame/audio-buffer timing, with a different mixer from the browser; audio is not guaranteed to be identical or sample-accurate. Pitch uses sample resampling; there is no time stretching.</li>
        </ul>
        <h4>Web / HTML5 builds</h4>
        <p>Godot’s Web build can read the music ZIP directly from <code>res://</code>. TrackrPlayer uses <code>ZIPReader</code> to read the JSON and WAVs into memory; there is no disk extraction. Include <code>*.zip</code> in the export filter, use the <b>Compatibility</b> renderer, and serve the exported game over HTTP(S).</p>
        <p>The addon selects <b>Stream</b> audio playback automatically so its panning and compressor work on Web. Start music from a player interaction, such as a Start button click or tap, to satisfy browser autoplay rules. A single-threaded Web export works without special isolation headers; enabling threads can reduce audio latency but requires cross-origin isolation on your host. See <a href="https://docs.godotengine.org/en/4.6/tutorials/export/exporting_for_web.html" target="_blank" rel="noreferrer">Godot’s Web export guide</a>.</p>
        <div className="godot-troubleshooting"><h4>If you don’t hear music</h4><p>Check Sequence File (use the music ZIP), connect <code>load_failed</code>, and call <code>play()</code> after loading. External mode needs <code>tick()</code> calls. Check the Music/Master bus volume and whether tracks were muted or soloed before exporting. If playback works in the editor but fails in a game build, check the <code>*.zip</code> or <code>*.json</code> export filter.</p></div>
        <p className="small-print">The addon download includes README.md for offline setup and the full API guide, plus FORMAT.md describing the sequence format.</p>
      </section>
      {fromExport&&<div className="godot-help-actions"><button className="button secondary" onClick={onClose}><ArrowLeft size={16}/>Back to export</button></div>}
    </article>
  </Modal>;
}
