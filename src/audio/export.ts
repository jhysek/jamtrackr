import { instrumentFor } from '../data/instruments';
import { timeline } from '../lib/music';
import type { Project } from '../types';
import { mixer, playVoice, samples } from './samples';

export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const frames = channels[0].length, count = channels.length;
  const buffer = new ArrayBuffer(44 + frames * count * 2), view = new DataView(buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, frames * count * 2, true);
  for (let i = 0; i < frames; i++) for (let channel = 0; channel < count; channel++) {
    const sample = Math.max(-1, Math.min(1, channels[channel][i]));
    view.setInt16(44 + (i * count + channel) * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return buffer;
}
export async function renderAudio(project: Project, ids: string[], loop: boolean) {
  const { events, duration } = timeline(project, ids);
  const sr = 44100;
  // Render three complete cycles and take the middle: voices crossing the boundary
  // and the compressor's state are already warm, with no duplicated final frame.
  const frames = Math.round(duration * sr);
  const context = new OfflineAudioContext(2, loop ? frames * 3 : frames + sr * 6, sr);
  const mix = mixer(context, project.tracks, context.destination);
  const buffers = new Map<string, AudioBuffer>();
  await Promise.all([...new Set(events.map(e => e.cell.instrument))].map(async id => {
    const instrument = instrumentFor(project, id);
    if (!instrument) throw new Error(`Missing sample ${id}.`);
    buffers.set(id, await samples.load(context, instrument));
  }));
  const cycles = loop ? 3 : 1;
  for (let cycle = 0; cycle < cycles; cycle++) for (const event of events) {
    const instrument = instrumentFor(project, event.cell.instrument)!;
    const start = event.time + cycle * frames / sr;
    const voice = playVoice(context, buffers.get(instrument.id)!, instrument, event.cell.note, event.cell.volume, mix.channels[event.track].gain, start);
    const atEnd = event.time + event.duration >= duration - .00001;
    let length = event.duration;
    if (atEnd && loop) {
      const first = events.find(e => e.track === event.track);
      // Include leading OFF cells as well as leading notes in the wrap cutoff.
      const leadingRows = ids.flatMap(id => project.patterns.find(p => p.id === id)!.rows);
      const firstCell = leadingRows.findIndex(row => !!row[event.track]);
      length += firstCell >= 0 ? firstCell * 60 / project.bpm / 4 : first?.time ?? 0;
    } else if (atEnd && !instrument.loop) length += 6;
    voice.stop(start + length);
  }
  const rendered = await context.startRendering();
  let length = loop ? frames : rendered.length;
  if (!loop) {
    while (length > frames && Math.max(Math.abs(rendered.getChannelData(0)[length - 1]), Math.abs(rendered.getChannelData(1)[length - 1])) < .0001) length--;
    length = Math.min(rendered.length, length + Math.round(sr * .03));
  }
  const channels = [0, 1].map(i => rendered.getChannelData(i).slice(loop ? frames : 0, loop ? frames * 2 : length));
  let peak = 0;
  for (const channel of channels) for (const value of channel) peak = Math.max(peak, Math.abs(value));
  if (peak > .98) channels.forEach(channel => { for (let i = 0; i < channel.length; i++) channel[i] *= .98 / peak; });
  return { channels, sampleRate: sr };
}
export function encodeMp3(channels: Float32Array[], sampleRate: number, onProgress: (progress: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' });
    const abort = () => { worker.terminate(); reject(new Error('Export was cancelled.')); };
    const finish = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = event => {
      if (event.data.error) { finish(); reject(new Error(event.data.error)); }
      else if (event.data.result) { finish(); resolve(event.data.result); }
      else onProgress(event.data.progress);
    };
    worker.onerror = event => { finish(); reject(new Error(event.message)); };
    worker.postMessage({ channels, sampleRate }, channels.map(c => c.buffer));
  });
}
export function download(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
