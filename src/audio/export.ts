import { instrumentFor } from '../data/instruments';
import { timeline } from '../lib/music';
import type { Project } from '../types';
import { mixer, playVoice, samples } from './samples';

export { encodeWav } from './pcm';

export type ExportFormat = 'wav' | 'mp3';
export interface RenderedAudio {
  channels: Float32Array[];
  sampleRate: number;
  start: number;
  frames: number;
  loop: boolean;
}
export interface ExportProgress { progress: number; status: string }
const cancelled = () => new DOMException('Export was cancelled.', 'AbortError');
const check = (signal?: AbortSignal) => { if (signal?.aborted) throw cancelled(); };
const yieldToPage = () => new Promise<void>(resolve => setTimeout(resolve, 0));
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(cancelled());
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
  });
}

export async function renderAudio(project: Project, ids: string[], loop: boolean,
  onProgress: (update: ExportProgress) => void = () => {}, signal?: AbortSignal): Promise<RenderedAudio> {
  check(signal);
  const sr = 44100;
  const duration = ids.reduce((rows, id) => rows + project.patterns.find(p => p.id === id)!.rows.length, 0) * 60 / project.bpm / 4;
  const frames = Math.round(duration * sr);
  // The second cycle already has wrapped voices and a warm compressor. A third
  // cycle cannot affect it. Bound the allocation before asking Web Audio for RAM.
  const totalFrames = loop ? frames * 2 : frames + sr * 6;
  if (totalFrames * 2 * Float32Array.BYTES_PER_ELEMENT > 256 * 1024 * 1024) {
    throw new Error('This export is too long to render safely in the browser. Export the current pattern or shorten the song.');
  }
  await yieldToPage(); check(signal);
  const { events } = timeline(project, ids);
  const context = new OfflineAudioContext(2, totalFrames, sr);
  const mix = mixer(context, project.tracks, context.destination);
  const buffers = new Map<string, AudioBuffer>();
  const voices = new Set<ReturnType<typeof playVoice>>();
  let suspension: Promise<void> | undefined;
  let rendering: Promise<AudioBuffer> | undefined;
  try {
    const used = [...new Set(events.map(e => e.cell.instrument))];
    let loaded = 0;
    onProgress({ progress: 0, status: 'Loading sounds…' });
    await abortable(Promise.all(used.map(async id => {
      const instrument = instrumentFor(project, id);
      if (!instrument) throw new Error(`Missing sample ${id}.`);
      buffers.set(id, await samples.load(context, instrument));
      if (!signal?.aborted) onProgress({ progress: ++loaded / used.length * .1, status: 'Loading sounds…' });
    })), signal);
    check(signal);
    const rows = ids.flatMap(id => project.patterns.find(p => p.id === id)!.rows);
    const leading = project.tracks.map((_, track) => Math.max(0, rows.findIndex(row => !!row[track])) * 60 / project.bpm / 4);
    // Schedule less than a second of voices at a time. Suspend at exact render
    // quantum boundaries so subsequent notes retain their original timing.
    const windowFrames = 128 * 256;
    const cycles = loop ? 2 : 1;
    let cycle = 0, index = 0;
    for (let from = 0; from < totalFrames; from += windowFrames) {
      check(signal);
      const end = Math.min(totalFrames, from + windowFrames);
      let deadline = performance.now() + 8;
      while (events.length && cycle < cycles) {
        const event = events[index];
        const start = event.time + cycle * frames / sr;
        if (start >= end / sr) break;
        const instrument = instrumentFor(project, event.cell.instrument)!;
        let voice: ReturnType<typeof playVoice>;
        voice = playVoice(context, buffers.get(instrument.id)!, instrument, event.cell.note, event.cell.volume,
          mix.channels[event.track].gain, start, () => voices.delete(voice));
        voices.add(voice);
        const atEnd = event.time + event.duration >= duration - .00001;
        let length = event.duration;
        if (atEnd && loop) length += leading[event.track];
        else if (atEnd && !instrument.loop) length += 6;
        voice.stop(start + length);
        if (++index === events.length) { index = 0; cycle++; }
        if (performance.now() >= deadline) {
          await yieldToPage(); check(signal); deadline = performance.now() + 8;
        }
      }
      suspension = end < totalFrames ? context.suspend(end / sr) : undefined;
      onProgress({ progress: .1 + .6 * from / totalFrames, status: 'Rendering your soundtrack…' });
      await yieldToPage(); check(signal);
      if (!rendering) {
        rendering = context.startRendering();
        // Cancellation may stop awaiting the render before the native engine finishes.
        void rendering.catch(() => {});
      } else await context.resume();
      if (suspension) await abortable(Promise.race([suspension, rendering.then(() => {})]), signal);
    }
    const rendered = await abortable(rendering!, signal);
    check(signal);
    onProgress({ progress: .7, status: 'Preparing audio…' });
    // Transfer these buffers directly to the encoder; cropping, peak scanning,
    // normalization and WAV/MP3 encoding all happen away from the UI thread.
    return { channels: [rendered.getChannelData(0), rendered.getChannelData(1)], sampleRate: sr,
      start: loop ? frames : 0, frames, loop };
  } finally {
    mix.dispose();
    for (const voice of voices) voice.stop(context.currentTime, true);
    // OfflineAudioContext has no close(). Let a cancelled render drain silently,
    // including an already scheduled suspension, rather than leaving it suspended.
    if (rendering && signal?.aborted) {
      void suspension?.then(() => context.resume()).catch(() => {});
      if (context.state === 'suspended') void context.resume().catch(() => {});
    }
  }
}

export function encodeAudio(audio: RenderedAudio, format: ExportFormat,
  onProgress: (update: ExportProgress) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(cancelled()); return; }
    const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    const abort = () => { finish(); reject(cancelled()); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = event => {
      if (event.data.error) { finish(); reject(new Error(event.data.error)); }
      else if (event.data.result) { finish(); resolve(event.data.result); }
      else onProgress(event.data);
    };
    worker.onerror = event => { finish(); reject(new Error(event.message || 'Audio export failed.')); };
    worker.onmessageerror = () => { finish(); reject(new Error('Audio export could not be received.')); };
    try { worker.postMessage({ ...audio, format }, audio.channels.map(c => c.buffer)); }
    catch (error) { finish(); reject(error); }
  });
}
export function download(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
