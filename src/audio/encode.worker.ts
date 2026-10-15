import { createEncoder } from 'wasm-media-encoders';
import { encodeWav } from './pcm';
import type { ExportFormat, RenderedAudio } from './export';

self.onmessage = async (event: MessageEvent<RenderedAudio & { format: ExportFormat }>) => {
  try {
    const { channels, sampleRate, start, frames, loop, format } = event.data;
    let end = loop ? start + frames : channels[0].length;
    if (!loop) {
      while (end > frames && Math.max(Math.abs(channels[0][end - 1]), Math.abs(channels[1][end - 1])) < .0001) end--;
      end = Math.min(channels[0].length, end + Math.round(sampleRate * .03));
    }
    let peak = 0;
    const blockSize = 1152 * 16;
    for (let offset = start; offset < end; offset += blockSize) {
      for (const channel of channels) for (let i = offset; i < Math.min(end, offset + blockSize); i++) peak = Math.max(peak, Math.abs(channel[i]));
      if ((offset - start) % (blockSize * 10) === 0) self.postMessage({ progress: .7 + .1 * (offset - start) / (end - start), status: 'Checking audio levels…' });
    }
    if (peak > .98) for (const channel of channels) for (let i = start; i < end; i++) channel[i] *= .98 / peak;
    const output = channels.map(channel => channel.subarray(start, end));
    let result: ArrayBuffer;
    if (format === 'wav') {
      self.postMessage({ progress: .85, status: 'Encoding WAV…' });
      result = encodeWav(output, sampleRate);
    } else {
      const encoder = await createEncoder('audio/mpeg', new URL('/vendor/mp3.wasm', self.location.origin).href);
      encoder.configure({ channels: 2, sampleRate, bitrate: 192 });
      const chunks: Uint8Array[] = [];
      for (let offset = 0; offset < output[0].length; offset += blockSize) {
        chunks.push(encoder.encode(output.map(c => c.subarray(offset, offset + blockSize))).slice());
        if (offset % (blockSize * 10) === 0) self.postMessage({ progress: .8 + .19 * offset / output[0].length, status: 'Encoding MP3…' });
      }
      chunks.push(encoder.finalize().slice());
      const bytes = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      result = bytes.buffer;
    }
    self.postMessage({ progress: 1, status: 'Download ready.' });
    self.postMessage({ result }, { transfer: [result] });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Audio export failed.' }); }
};
