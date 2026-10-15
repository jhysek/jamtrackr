extends Node
## Example of a separate clock owner. Rate zero stops ticks while samples keep running.
signal tick

var running := false
var rows_per_second := 8.0
var _phase := 0.0

func start() -> void:
	_phase = 0.0
	running = true
	tick.emit()

func _process(delta: float) -> void:
	if not running:
		return
	_phase += delta * rows_per_second
	while _phase >= 1.0 and running:
		_phase -= 1.0
		tick.emit()
