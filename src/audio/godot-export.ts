import { instrumentFor } from '../data/instruments';
import { godotSequence } from '../lib/godot-sequence';
import { zip, type ZipEntry } from '../lib/zip';
import type { Project } from '../types';
import type { ExportProgress } from './export';
import { encodeWav } from './pcm';

const MAX_BYTES = 256 * 1024 * 1024;
const check = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Export was cancelled.', 'AbortError');
};
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Export was cancelled.', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
  });
}

export async function exportGodot(project: Project, ids: string[], loop: boolean,
  onProgress: (update: ExportProgress) => void = () => {}, signal?: AbortSignal): Promise<Blob> {
  check(signal);
  const sequence = godotSequence(project, ids, loop);
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [{ name: 'sequence.json', data: encoder.encode(JSON.stringify(sequence, null, 2)) }];
  let bytes = entries[0].data.length;
  const context = sequence.samples.length ? new OfflineAudioContext(2, 1, 44100) : undefined;
  for (const [index, sample] of sequence.samples.entries()) {
    check(signal);
    onProgress({ progress: index / sequence.samples.length * .8, status: `Packing sound ${index + 1} of ${sequence.samples.length}…` });
    const instrument = instrumentFor(project, sample.id)!;
    const response = await fetch(instrument.url, { signal });
    if (!response.ok) throw new Error(`Sample ${sample.name} could not be loaded.`);
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error(`Sample ${sample.name} is too large to export.`);
    const original = await response.arrayBuffer(); check(signal);
    if (original.byteLength > MAX_BYTES) throw new Error(`Sample ${sample.name} is too large to export.`);
    const buffer = await abortable(context!.decodeAudioData(original), signal); check(signal);
    if (buffer.numberOfChannels > 2) throw new Error(`Sample ${sample.name} must be mono or stereo for Godot export.`);
    const size = 44 + buffer.length * buffer.numberOfChannels * 2;
    if (bytes + size > MAX_BYTES) throw new Error('This sample pack exceeds 256 MiB. Export a pattern or use fewer sounds.');
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
    entries.push({ name: sample.file, data: new Uint8Array(encodeWav(channels, buffer.sampleRate)) });
    bytes += size;
    await new Promise<void>(resolve => setTimeout(resolve, 0)); check(signal);
  }
  entries.push({ name: 'CREDITS.txt', data: encoder.encode(`Samples used in ${sequence.title}\n\n` + sequence.samples.map(sample =>
    `${sample.name}\nFile: ${sample.file}\nSource: ${sample.source}\nLicense: ${sample.license}\n`).join('\n')) });
  entries.push({ name: 'README.txt', data: encoder.encode(
    'trackr-sequence v1\n\nLoad this ZIP with the Godot 4.5+ TrackrPlayer addon, or extract it and load sequence.json.\n' +
    'The addon and documentation are in the trackr repository under godot/.\n' +
    'Add *.zip to your Godot export preset non-resource include filter to bundle this pack.\n' +
    'Time is measured in rows (4 rows per beat). Mute/solo are baked into this export.\n' +
    'WAVs are individual mono/stereo 16-bit PCM samples, not a rendered soundtrack.\n') });
  return zip(entries, signal, progress => onProgress({ progress: .8 + .2 * progress, status: 'Building Godot ZIP…' }));
}
