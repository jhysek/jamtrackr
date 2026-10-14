import type { Instrument } from '../types';

export class Samples {
  private buffers = new Map<string, Promise<AudioBuffer>>();
  load(context: BaseAudioContext, instrument: Instrument) {
    const key = instrument.id + instrument.url;
    if (!this.buffers.has(key)) {
      const promise = fetch(instrument.url).then(response => {
        if (!response.ok) throw new Error(`Sample ${instrument.name} could not be loaded.`);
        return response.arrayBuffer();
      }).then(data => context.decodeAudioData(data));
      this.buffers.set(key, promise);
      promise.catch(() => this.buffers.delete(key));
    }
    return this.buffers.get(key)!;
  }
}
export const samples = new Samples();

export interface Voice { stop: (at: number, immediate?: boolean) => void }
export function playVoice(context: BaseAudioContext, buffer: AudioBuffer, instrument: Instrument,
  note: number, volume: number, output: AudioNode, time: number, onEnded?: () => void): Voice {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = 2 ** ((note - instrument.rootNote) / 12);
  if (instrument.loop) {
    source.loop = true; source.loopStart = instrument.loop.start; source.loopEnd = instrument.loop.end;
  }
  const envelope = context.createGain();
  const level = instrument.gain * volume / 100;
  const attack = instrument.attack ?? 0.003;
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(level, time + attack);
  source.connect(envelope).connect(output);
  source.start(time);
  let stopAt = Infinity;
  source.onended = () => { source.disconnect(); envelope.disconnect(); onEnded?.(); };
  return { stop: (at, immediate = false) => {
    if (at >= stopAt) return;
    stopAt = at;
    const release = immediate ? 0.012 : instrument.release ?? 0.012;
    const currentLevel = level * Math.max(0, Math.min(1, (at - time) / attack));
    envelope.gain.cancelScheduledValues(at);
    envelope.gain.setValueAtTime(currentLevel, at);
    envelope.gain.linearRampToValueAtTime(0, at + release);
    source.stop(at + release + 0.003);
  } };
}

export function mixer(context: BaseAudioContext, tracks: { volume: number; pan: number }[], destination: AudioNode) {
  const master = context.createGain(); master.gain.value = 0.65;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -6; compressor.knee.value = 4; compressor.ratio.value = 8;
  compressor.attack.value = 0.003; compressor.release.value = 0.12;
  master.connect(compressor).connect(destination);
  const channels = tracks.map(track => {
    const gain = context.createGain(); gain.gain.value = track.volume;
    const pan = context.createStereoPanner(); pan.pan.value = track.pan;
    gain.connect(pan).connect(master);
    return { gain, pan };
  });
  return { master, compressor, channels, dispose: () => {
    master.disconnect(); compressor.disconnect(); channels.forEach(c => { c.gain.disconnect(); c.pan.disconnect(); });
  } };
}
