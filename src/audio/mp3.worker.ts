import { createEncoder } from 'wasm-media-encoders';

self.onmessage = async (event: MessageEvent<{ channels: Float32Array[]; sampleRate: number }>) => {
  try {
    const { channels, sampleRate } = event.data;
    const encoder = await createEncoder('audio/mpeg', new URL('/vendor/mp3.wasm', self.location.origin).href);
    encoder.configure({ channels: 2, sampleRate, bitrate: 192 });
    const chunks: Uint8Array[] = [];
    for (let offset = 0; offset < channels[0].length; offset += 1152 * 16) {
      chunks.push(encoder.encode(channels.map(c => c.subarray(offset, offset + 1152 * 16))).slice());
      if (offset % (1152 * 160) === 0) self.postMessage({ progress: offset / channels[0].length });
    }
    chunks.push(encoder.finalize().slice());
    const result = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
    self.postMessage({ result: result.buffer }, { transfer: [result.buffer] });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'MP3 export failed.' }); }
};
