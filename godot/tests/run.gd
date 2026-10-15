extends SceneTree

const Player = preload("res://addons/trackr/trackr_player.gd")
var failures: Array[String] = []
var pack: String

func _initialize() -> void:
	pack = ProjectSettings.globalize_path("res://").path_join("../output/godot/fixture.zip").simplify_path()
	call_deferred("_run")

func _check(condition: bool, message: String) -> void:
	if not condition:
		failures.append(message)
		printerr("FAIL: " + message)

func _new_player(path: String = "") -> Player:
	var player := Player.new()
	root.add_child(player)
	player.set_process(false)
	_check(player.load_sequence(path if not path.is_empty() else pack) == OK, "load " + path)
	return player

func _jump(player: Player, seconds: float) -> void:
	player._advance(seconds)
	player._last_process_usec = Time.get_ticks_usec()

func _run() -> void:
	var base_buses := AudioServer.bus_count
	# Exercise the same property storage/instantiation path as an Inspector-configured scene.
	var configured := preload("res://addons/trackr/trackr_player.tscn").instantiate() as Player
	configured.sequence_file = pack
	configured.bpm = 90.0
	configured.playback_mode = Player.PlaybackMode.EXTERNAL
	var scene := PackedScene.new()
	_check(scene.pack(configured) == OK, "configured player can be saved as a scene")
	configured.free()
	var automatic := scene.instantiate() as Player
	var automatic_errors: Array = []
	automatic.load_failed.connect(func(message: String): automatic_errors.append(message))
	root.add_child(automatic)
	automatic.set_process(false)
	_check(automatic.sequence_file == pack and automatic._streams.size() == 2 and automatic_errors.is_empty(), "Inspector ZIP survives scene serialization and loads on ready")
	_check(is_equal_approx(automatic.bpm, 90.0) and automatic.playback_mode == Player.PlaybackMode.EXTERNAL, "Inspector BPM and mode survive scene serialization and automatic loading")
	_check(not automatic.playing and automatic.current_row == -1, "automatic loading waits for playback to start")
	automatic.play()
	_jump(automatic, 1.0)
	_check(automatic.playing and automatic.current_row == -1, "Inspector external mode waits for the first tick after play")
	automatic.tick()
	_check(automatic.current_row == 0 and automatic._voices.size() == 2, "configured ZIP plays without calling load_sequence")
	_jump(automatic, 1.0)
	_check(automatic.current_row == 0, "Inspector external mode never advances rows without ticks")
	automatic.playback_mode = Player.PlaybackMode.INTERNAL
	automatic.play()
	_jump(automatic, 0.16)
	_check(automatic.current_row == 0, "Inspector BPM controls the internal row interval")
	_jump(automatic, 0.01)
	_check(automatic.current_row == 1, "Inspector internal mode advances at its configured BPM")
	_check(automatic.load_sequence(pack) == OK and is_equal_approx(automatic.bpm, 90.0), "explicit sequence loading also preserves configured BPM")
	automatic.free()
	var player := _new_player()
	_check(player._streams.size() == 2, "ZIP contains two portable WAVs")
	var stream: AudioStreamWAV = player._streams.sustain
	_check(stream.loop_mode == AudioStreamWAV.LOOP_FORWARD and stream.loop_begin == 4410 and stream.loop_end == 22050, "loop seconds converted to sample frames")
	player.start_external()
	_check(player.current_row == -1 and player._voices.is_empty(), "external mode waits for first tick")
	player.tick()
	_check(player.current_row == 0 and player._voices.size() == 2, "first tick plays row zero, including simultaneous tracks")
	var sustained: Player.Voice = player._active[0]
	_check(sustained.player.playback_type == AudioServer.PLAYBACK_TYPE_STREAM, "voices use Stream playback so Web exports retain audio effects")
	_check(is_equal_approx(sustained.gain, 0.48), "sample gain multiplied by note volume")
	_check(is_equal_approx(sustained.player.pitch_scale, 1.0), "root-note pitch")
	_jump(player, 10.0)
	_check(player.current_row == 0 and is_equal_approx(player._idle_gain, 1.0), "idle fade disabled by default; no automatic rows")
	for i in 3:
		player.tick()
	_check(player._active[0] == sustained, "empty rows retain sustain")
	player.tick()
	_check(not player._active.has(0) and sustained.release_age >= 0.0, "OFF releases the active voice")
	_jump(player, 0.21)
	_check(not player._voices.has(sustained), "release completes and recycles the voice")
	player.start_external()
	for i in 61:
		player.tick()
	sustained = player._active[0]
	_check(is_equal_approx(sustained.player.pitch_scale, 2.0), "octave transposition doubles playback rate")
	for i in 4:
		player.tick()
	_check(player.current_order == 1 and player.current_row == 0 and player._active[0] == sustained, "sustain crosses pattern boundary")
	for i in 4:
		player.tick()
	_check(player._active[0] != sustained and sustained.release_age >= 0.0, "next note releases previous voice across patterns")

	player.start_external()
	player.idle_timeout = 1.0
	player.idle_fade_duration = 0.25
	player.tick()
	sustained = player._active[0]
	_jump(player, 0.99)
	_check(is_equal_approx(player._idle_gain, 1.0), "idle delay does not fade early")
	_jump(player, 0.135)
	_check(absf(player._idle_gain - 0.5) < 0.001, "fade starts exactly at idle threshold even within a frame")
	player.tick()
	_jump(player, 0.031)
	_check(is_equal_approx(player._idle_gain, 1.0) and player._active[0] == sustained and player.current_row == 1, "tick during fade restores gain without retriggering sample")
	_jump(player, 1.3)
	_check(is_zero_approx(player._idle_gain) and AudioServer.is_bus_mute(AudioServer.get_bus_index(player._fade_bus)), "idle fade reaches actual silence")
	var other := _new_player()
	other.start_external()
	other.tick()
	_check(not AudioServer.is_bus_mute(AudioServer.get_bus_index(other._fade_bus)), "idle fade is isolated from other player instances")
	player.tick()
	_jump(player, 0.031)
	_check(is_equal_approx(player._idle_gain, 1.0) and player.current_row == 2 and player._active[0] == sustained, "tick after silence resumes next row and restores ongoing sample")
	_jump(player, 1.3)
	player.idle_timeout = 0.0
	_jump(player, 0.031)
	_check(is_equal_approx(player._idle_gain, 1.0), "disabling idle fade restores volume")

	player.start_external()
	player.idle_timeout = 1.0
	player.tick()
	_jump(player, 0.25)
	player.pause()
	var age: float = player._active[0].age
	var idle_age := player._idle_elapsed
	_jump(player, 5.0)
	player.tick()
	_check(player.current_row == 0 and player._active[0].player.stream_paused, "pause freezes playback and ignores ticks")
	_check(player._active[0].age == age and player._idle_elapsed == idle_age, "pause freezes envelope and idle timeout")
	player.resume()
	_jump(player, 0.1)
	_check(not player._active[0].player.stream_paused and is_equal_approx(player._idle_gain, 1.0), "resume keeps voice and excludes paused duration")

	player.play(120.0)
	_jump(player, 0.0625)
	player.set_bpm(60.0)
	_jump(player, 0.123)
	_check(player.current_row == 0, "tempo change preserves half-row phase")
	_jump(player, 0.003)
	_check(player.current_row == 1, "new BPM schedules the remaining half-row")

	var internal_rows: Array = []
	var external_rows: Array = []
	player.row_changed.connect(func(order: int, id: String, row: int): internal_rows.append([order, id, row]))
	other.row_changed.connect(func(order: int, id: String, row: int): external_rows.append([order, id, row]))
	player.play(120.0)
	other.start_external()
	other.tick()
	for i in 200:
		_jump(player, 0.125)
		other.tick()
	_check(internal_rows == external_rows, "internal and external clocks produce identical rows across pattern and song loops")
	_check(player.current_order == 0 and player.current_row == 8, "song loop preserves repeated order entries")

	var extracted := pack.get_base_dir().path_join("fixture")
	var short := _new_player(extracted.path_join("short.json"))
	var ended := [0]
	short.finished.connect(func(): ended[0] += 1)
	short.start_external()
	short.tick()
	short.tick()
	_check(short.playing and ended[0] == 0, "last row receives a complete tick interval")
	short.tick()
	_check(not short.playing and ended[0] == 1 and short._voices[0].release_age >= 0.0, "following tick finishes and releases sustain")
	short.tick()
	_check(ended[0] == 1, "finished only emitted once")
	short.idle_timeout = 0.1
	short.idle_fade_duration = 0.1
	short.start_external()
	short.tick()
	_jump(short, 0.25)
	short.tick()
	short.tick()
	_jump(short, 0.04)
	_check(is_equal_approx(short._idle_gain, 1.0), "output recovery completes even when the boundary tick finishes the song")
	var errors: Array = []
	short.load_failed.connect(func(message: String): errors.append(message))
	_check(short.load_sequence(extracted.path_join("invalid.json")) != OK and errors.size() == 1, "invalid sample references are reported")
	short.start_external()
	short.tick()
	_check(short.current_row == 0, "failed load preserves previous sequence")

	player.stop()
	_check(player._voices.is_empty() and player.current_row == -1, "stop resets voices and position")
	player.free()
	other.free()
	short.free()
	_check(AudioServer.bus_count == base_buses, "all per-instance buses are removed on disposal")
	var tiny := _new_player(extracted.path_join("tiny.json"))
	var capture := AudioEffectCapture.new()
	var capture_index := AudioServer.get_bus_effect_count(0)
	AudioServer.add_bus_effect(0, capture)
	# Initialize capture on the audio thread before triggering a sub-frame sound.
	await create_timer(0.05).timeout
	tiny.start_external()
	tiny.tick()
	await create_timer(0.15).timeout
	var captured := capture.get_buffer(capture.get_frames_available())
	var peak := 0.0
	for frame in captured:
		peak = maxf(peak, maxf(absf(frame.x), absf(frame.y)))
	_check(peak > 0.0001, "a 4ms one-shot is audible before the first scene envelope update")
	tiny.free()
	AudioServer.remove_bus_effect(0, capture_index)
	for path in OS.get_cmdline_user_args():
		var browser := _new_player(path)
		browser.play(120.0)
		_jump(browser, 0.5)
		_check(browser.current_row == 4, "real browser export loads and advances: " + path)
		browser.free()
	# Let the audio server drain stopped playback objects before shutting down.
	await create_timer(0.05).timeout
	if failures.is_empty():
		print("TrackrPlayer: all integration checks passed")
	else:
		printerr("TrackrPlayer: %d checks failed" % failures.size())
	quit(0 if failures.is_empty() else 1)
