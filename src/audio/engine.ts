import { instrumentFor } from '../data/instruments';
import { audibleTracks, quantizeRow, rowSeconds } from '../lib/music';
import { ROWS, type Project } from '../types';
import { mixer, playVoice, samples, type Voice } from './samples';

export interface PlayPosition { row: number; order: number; patternId: string }
export class AudioEngine {
  context?: AudioContext;
  analyser?: AnalyserNode;
  private mix?: ReturnType<typeof mixer>;
  private timer?: ReturnType<typeof setTimeout>;
  private frame = 0;
  private generation = 0;
  private voices = new Map<number, Voice>();
  private clicks = new Map<OscillatorNode, boolean>();
  private buffers = new Map<string, AudioBuffer>();
  private queue: { at: number; position: PlayPosition }[] = [];
  startTime = 0;
  running = false;
  async unlock() {
    this.context ??= new AudioContext({ latencyHint: 'interactive', sampleRate: 44100 });
    if (this.context.state === 'suspended') await this.context.resume();
    return this.context;
  }
  async preview(project: Project, id: string, note: number, track: number): Promise<Voice> {
    const context = await this.unlock();
    const instrument = instrumentFor(project, id);
    if (!instrument) throw new Error('Sample is missing from the library.');
    const buffer = await samples.load(context, instrument);
    const gain = context.createGain(); gain.gain.value = (project.tracks[track]?.volume ?? .7) * .65;
    const pan = context.createStereoPanner(); pan.pan.value = project.tracks[track]?.pan ?? 0;
    gain.connect(pan).connect(context.destination);
    // Keep the output alive until the source actually ends, including a scheduled
    // preview and the long release of a pad. One-shots clean up naturally too.
    return playVoice(context, buffer, instrument, note, 75, gain, context.currentTime, () => {
      gain.disconnect(); pan.disconnect();
    });
  }
  private click(at: number, accent: boolean, countIn = false) {
    const context = this.context!;
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.frequency.value = accent ? 1100 : 750;
    gain.gain.setValueAtTime(.08, at); gain.gain.exponentialRampToValueAtTime(.001, at + .08);
    oscillator.connect(gain).connect(context.destination);
    this.clicks.set(oscillator, countIn);
    oscillator.onended = () => { this.clicks.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(at); oscillator.stop(at + .09);
  }
  private stopClicks(includeCountIn = true) {
    if (!this.context) return;
    for (const [oscillator, countIn] of this.clicks) if (includeCountIn || !countIn) {
      oscillator.stop(this.context.currentTime); this.clicks.delete(oscillator);
    }
  }
  stop() {
    this.generation++;
    this.running = false;
    clearTimeout(this.timer); cancelAnimationFrame(this.frame);
    if (this.context) for (const voice of this.voices.values()) voice.stop(this.context.currentTime, true);
    this.stopClicks();
    this.voices.clear(); this.queue = [];
    const mix = this.mix, analyser = this.analyser;
    this.mix = undefined;
    if (mix) setTimeout(() => { mix.dispose(); analyser?.disconnect(); }, 40);
  }
  recordingRow(bpm: number) {
    if (!this.running || !this.context || this.context.currentTime < this.startTime) return undefined;
    return quantizeRow(this.context.currentTime - this.startTime, bpm);
  }
  async start(getProject: () => Project, mode: 'pattern' | 'song', patternId: string, repeat: boolean,
    recordTrack: number | undefined, onPosition: (p: PlayPosition) => void, onEnd: () => void, onCount: (count: number) => void,
    getMetronome: () => boolean = () => false) {
    this.stop();
    const token = this.generation;
    const context = await this.unlock();
    const initial = getProject();
    const ids = mode === 'pattern' ? [patternId] : initial.order;
    const used = new Set(ids.flatMap(id => initial.patterns.find(p => p.id === id)!.rows.flat().filter(Boolean).map(c => c!.instrument)));
    await Promise.all([...used].map(async id => {
      const instrument = instrumentFor(initial, id);
      if (!instrument) throw new Error(`Missing sample ${id}.`);
      this.buffers.set(id, await samples.load(context, instrument));
    }));
    if (token !== this.generation) return;
    this.analyser = context.createAnalyser(); this.analyser.fftSize = 256;
    this.analyser.connect(context.destination);
    this.mix = mixer(context, initial.tracks, this.analyser);
    const seconds = rowSeconds(initial.bpm);
    this.startTime = context.currentTime + .06 + (recordTrack !== undefined ? seconds * 16 : 0);
    let nextTime = this.startTime, row = 0, order = 0, endAt = Infinity;
    if (recordTrack !== undefined) for (let beat = 0; beat < 4; beat++) {
      const at = this.startTime - (4 - beat) * seconds * 4;
      this.click(at, beat === 0, true);
    }
    this.running = true;
    const schedule = () => {
      if (!this.running || token !== this.generation) return;
      const project = getProject();
      const metronome = recordTrack !== undefined && getMetronome();
      if (!metronome) this.stopClicks(false);
      const audible = audibleTracks(project);
      this.mix?.channels.forEach((channel, i) => {
        channel.gain.gain.setTargetAtTime(audible[i] ? project.tracks[i].volume : 0, context.currentTime, .01);
        channel.pan.pan.setTargetAtTime(project.tracks[i].pan, context.currentTime, .01);
      });
      while (nextTime < context.currentTime + .1 && endAt === Infinity) {
        const pattern = project.patterns.find(p => p.id === ids[order]);
        if (!pattern) { this.stop(); onEnd(); return; }
        if (metronome && row % 4 === 0) this.click(nextTime, row % 16 === 0);
        for (let track = 0; track < project.trackCount; track++) {
          if (track === recordTrack) continue;
          const cell = pattern.rows[row][track];
          if (!cell) continue;
          this.voices.get(track)?.stop(nextTime);
          this.voices.delete(track);
          if (cell.note < 0 || !audible[track]) continue;
          const instrument = instrumentFor(project, cell.instrument);
          const buffer = this.buffers.get(cell.instrument);
          if (instrument && buffer && this.mix) this.voices.set(track, playVoice(context, buffer, instrument, cell.note, cell.volume, this.mix.channels[track].gain, nextTime));
          else if (instrument) samples.load(context, instrument).then(b => this.buffers.set(instrument.id, b)).catch(() => {});
        }
        this.queue.push({ at: nextTime, position: { row, order, patternId: pattern.id } });
        nextTime += rowSeconds(project.bpm);
        if (++row === ROWS) {
          row = 0;
          if (++order === ids.length) {
            order = 0;
            if (!repeat) endAt = nextTime;
          }
        }
      }
      this.timer = setTimeout(schedule, 25);
    };
    let lastCount = -1;
    const draw = () => {
      if (!this.running || token !== this.generation) return;
      const count = Math.max(0, Math.ceil((this.startTime - context.currentTime) / (seconds * 4)));
      if (count !== lastCount) { onCount(count); lastCount = count; }
      let current: PlayPosition | undefined;
      while (this.queue[0]?.at <= context.currentTime) current = this.queue.shift()!.position;
      if (current) onPosition(current);
      if (context.currentTime >= endAt) { this.stop(); onEnd(); return; }
      this.frame = requestAnimationFrame(draw);
    };
    schedule(); draw();
  }
}
export const engine = new AudioEngine();
