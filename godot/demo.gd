extends Control

const Player = preload("res://addons/trackr/trackr_player.gd")
const Clock = preload("res://demo_clock.gd")

var player: Player
var clock: Clock
var status: Label
var path_input: LineEdit
var tempo: SpinBox
var repeat: CheckBox
var _clock_before_pause := false

func _ready() -> void:
	player = Player.new()
	add_child(player)
	clock = Clock.new()
	add_child(clock)
	clock.tick.connect(player.tick)
	player.finished.connect(func(): clock.running = false; status.text = "Finished (one-shot tails may still be playing).")
	player.load_failed.connect(func(message: String): status.text = message)
	player.row_changed.connect(func(order: int, pattern: String, row: int):
		status.text = "Order %d · Pattern %s · Row %02d" % [order + 1, pattern, row])
	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 24)
	add_child(margin)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 16)
	margin.add_child(box)
	var title := Label.new()
	title.text = "TrackrPlayer"
	title.add_theme_font_size_override("font_size", 28)
	box.add_child(title)
	var description := Label.new()
	description.text = "Export a Godot ZIP from trackr, then open it here.\nExternal clock rate changes row timing; pitch stays determined by notes."
	box.add_child(description)
	var file_row := HBoxContainer.new()
	box.add_child(file_row)
	path_input = LineEdit.new()
	path_input.placeholder_text = "res://music/soundtrack.zip or /path/to/sequence.json"
	path_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	file_row.add_child(path_input)
	_button(file_row, "Load path", func(): _load(path_input.text))
	var dialog := FileDialog.new()
	dialog.access = FileDialog.ACCESS_FILESYSTEM
	dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	dialog.filters = PackedStringArray(["*.zip ; Trackr sequence ZIP", "*.json ; Sequence manifest"])
	dialog.file_selected.connect(_load)
	add_child(dialog)
	_button(file_row, "Browse…", func(): dialog.popup_centered_ratio(0.8))
	var options := HBoxContainer.new()
	box.add_child(options)
	tempo = _spin(options, "BPM", 1, 960, 120, 1)
	tempo.value_changed.connect(player.set_bpm)
	repeat = CheckBox.new()
	repeat.text = "Loop"
	repeat.button_pressed = true
	repeat.toggled.connect(func(value: bool): player.loop = value)
	options.add_child(repeat)
	var controls := HBoxContainer.new()
	box.add_child(controls)
	_button(controls, "Internal BPM", func(): clock.running = false; player.play(tempo.value))
	_button(controls, "External clock", func(): player.start_external(); clock.start())
	_button(controls, "One tick", func(): clock.running = false; player.tick())
	_button(controls, "Pause", func(): _clock_before_pause = clock.running; clock.running = false; player.pause())
	_button(controls, "Resume", func(): player.resume(); clock.running = _clock_before_pause)
	_button(controls, "Stop", func(): clock.running = false; player.stop(); status.text = "Stopped.")
	var rate_label := Label.new()
	rate_label.text = "External clock: 8.0 rows/second (zero stops ticks)"
	box.add_child(rate_label)
	var rate := HSlider.new()
	rate.min_value = 0.0
	rate.max_value = 24.0
	rate.step = 0.05
	rate.value = 8.0
	rate.value_changed.connect(func(value: float):
		clock.rows_per_second = value
		rate_label.text = "External clock: %.2f rows/second (zero stops ticks)" % value)
	box.add_child(rate)
	var idle_options := HBoxContainer.new()
	box.add_child(idle_options)
	var timeout := _spin(idle_options, "Idle delay (0 = off)", 0, 60, 0, 0.1)
	timeout.value_changed.connect(func(value: float): player.idle_timeout = value)
	var fade := _spin(idle_options, "Fade duration", 0, 10, 0.25, 0.05)
	fade.value_changed.connect(func(value: float): player.idle_fade_duration = value)
	status = Label.new()
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	status.text = "Load a sequence to begin. Set idle delay to 1s to try automatic fading."
	box.add_child(status)
	# A bundled ZIP can be supplied for a packaged demo; otherwise use the file picker.
	if FileAccess.file_exists("res://music/demo.zip"):
		_load("res://music/demo.zip")

func _load(path: String) -> void:
	if player.load_sequence(path) == OK:
		clock.running = false
		path_input.text = path
		tempo.value = player.bpm
		repeat.button_pressed = player.loop
		status.text = "Loaded. Choose Internal BPM or External clock."

func _button(parent: Node, text: String, callback: Callable) -> void:
	var button := Button.new()
	button.text = text
	button.pressed.connect(callback)
	parent.add_child(button)

func _spin(parent: Node, text: String, minimum: float, maximum: float, value: float, step: float) -> SpinBox:
	var label := Label.new()
	label.text = text
	parent.add_child(label)
	var spin := SpinBox.new()
	spin.min_value = minimum
	spin.max_value = maximum
	spin.step = step
	spin.value = value
	parent.add_child(spin)
	return spin
