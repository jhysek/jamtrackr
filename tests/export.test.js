import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAudio, encodeAudio } from '../src/audio/export.ts';
import { samples } from '../src/audio/samples.ts';
import { createProject } from '../src/data/templates.ts';

function offline(t) {
  const contexts = [];
  const original = globalThis.OfflineAudioContext;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect(target) { return target; }, disconnect() { this.disconnected = true; } });
  globalThis.OfflineAudioContext = class {
    constructor(channels, length, sampleRate) {
      Object.assign(this, { channels, length, sampleRate, currentTime: 0, state: 'suspended', sources: [], destination: node() });
      contexts.push(this);
    }
    createGain() { return { ...node(), gain: param() }; }
    createStereoPanner() { return { ...node(), pan: param() }; }
    createDynamicsCompressor() { return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }; }
    createBufferSource() {
      const context = this;
      const source = { ...node(), playbackRate: param(), createdAt: this.currentTime,
        start(at) { assert.ok(at >= context.currentTime, 'Future batches never schedule notes in the past'); this.startAt = at; },
        stop(at) { this.stopAt = at; },
      };
      this.sources.push(source); return source;
    }
    suspend(at) {
      assert.equal(this.state, 'suspended');
      return new Promise(resolve => { this.pending = { at, resolve }; });
    }
    advance() {
      setTimeout(() => {
        const pending = this.pending; this.pending = undefined;
        this.currentTime = pending?.at ?? this.length / this.sampleRate;
        for (const source of this.sources) if (!source.ended && source.stopAt <= this.currentTime) { source.ended = true; source.onended?.(); }
        if (pending) { this.state = 'suspended'; pending.resolve(); }
        else { this.state = 'closed'; this.complete({ getChannelData: () => new Float32Array(this.length) }); }
      }, 0);
    }
    startRendering() { this.state = 'running'; return new Promise(resolve => { this.complete = resolve; this.advance(); }); }
    async resume() { if (this.state === 'closed') return; this.state = 'running'; this.advance(); }
  };
  t.mock.method(samples, 'load', async () => ({}));
  t.after(() => { if (original) globalThis.OfflineAudioContext = original; else delete globalThis.OfflineAudioContext; });
  return contexts;
}

test('export renders in bounded scheduling batches, preserves loop cutoffs and yields to the page', async t => {
  const contexts = offline(t), project = createProject('blank'), pattern = project.patterns[0];
  pattern.rows[4][0] = { note: -1, instrument: 'piano', volume: 80 };
  for (const row of [8, 60]) pattern.rows[row][0] = { note: 60, instrument: 'piano', volume: 80 };
  let ticks = 0; const timer = setInterval(() => ticks++, 0); t.after(() => clearInterval(timer));
  const progress = [];
  const audio = await renderAudio(project, [pattern.id], true, update => progress.push(update.progress));
  const context = contexts[0];
  assert.equal(context.length, 44100 * 16, 'Only two cycles are needed');
  assert.equal(audio.start, 44100 * 8); assert.equal(audio.frames, 44100 * 8);
  assert.deepEqual(context.sources.map(source => source.startAt), [1, 7.5, 9, 15.5]);
  assert.ok(context.sources[1].stopAt < 9, 'Leading OFF cuts a wrapped voice before the first note');
  assert.ok(context.sources[1].createdAt > 0, 'Later voices are only scheduled after a render suspension');
  assert.ok(ticks > 2, 'Timers and UI work run between batches');
  assert.equal(progress.at(-1), .7);
  assert.ok(progress.every((value, i) => i === 0 || value >= progress[i - 1]));
});

test('cancelling during rendering rejects promptly and drains the suspended context', async t => {
  const contexts = offline(t), project = createProject('blank'), controller = new AbortController();
  await assert.rejects(renderAudio(project, project.order, true, update => {
    if (update.progress > .1) controller.abort();
  }, controller.signal), { name: 'AbortError' });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(contexts[0].state, 'closed', 'No native render is left suspended after cancellation');
});

test('cancelling sample loading does not wait for a stalled download', async t => {
  offline(t); t.mock.method(samples, 'load', () => new Promise(() => {}));
  const project = createProject('synthwave'), controller = new AbortController();
  const rendering = renderAudio(project, project.order, true, update => {
    if (update.status === 'Loading sounds…') setTimeout(() => controller.abort(), 0);
  }, controller.signal);
  await assert.rejects(rendering, { name: 'AbortError' });
});

test('unsafe render allocations and already cancelled exports fail before creating audio contexts', async t => {
  const contexts = offline(t), project = createProject('blank');
  project.bpm = 40; project.order = Array(256).fill(project.order[0]);
  await assert.rejects(renderAudio(project, project.order, true), /too long to render safely/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(renderAudio(project, project.order, true, undefined, controller.signal), { name: 'AbortError' });
  assert.equal(contexts.length, 0);
});

test('encoder transfers audio, reports progress and terminates on completion, cancellation and errors', async t => {
  const workers = [], original = globalThis.Worker;
  globalThis.Worker = class {
    constructor() { workers.push(this); }
    postMessage(message, transfer) { this.message = message; this.transfer = transfer; }
    terminate() { this.terminated = true; }
  };
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  const audio = { channels: [new Float32Array(4), new Float32Array(4)], sampleRate: 44100, start: 0, frames: 4, loop: true };
  const progress = [], controller = new AbortController();
  const result = encodeAudio(audio, 'mp3', update => progress.push(update.progress), controller.signal);
  const worker = workers[0]; assert.deepEqual(worker.transfer, audio.channels.map(channel => channel.buffer));
  worker.onmessage({ data: { progress: .9, status: 'Encoding MP3…' } });
  const bytes = new ArrayBuffer(4); worker.onmessage({ data: { result: bytes } });
  assert.equal(await result, bytes); assert.equal(worker.terminated, true); assert.deepEqual(progress, [.9]);
  const cancelled = encodeAudio(audio, 'wav', () => {}, controller.signal); controller.abort();
  await assert.rejects(cancelled, { name: 'AbortError' }); assert.equal(workers[1].terminated, true);
  const failed = encodeAudio(audio, 'mp3', () => {}); workers[2].onerror({ message: 'Encoder failed' });
  await assert.rejects(failed, /Encoder failed/); assert.equal(workers[2].terminated, true);
  await assert.rejects(encodeAudio(audio, 'mp3', () => {}, controller.signal), { name: 'AbortError' });
  assert.equal(workers.length, 3, 'An already aborted export never starts a worker');
});

let encodeInWorker;
async function workerResult(t, data) {
  const original = globalThis.self, messages = [];
  globalThis.self = { location: { origin: 'http://export.test' }, postMessage(message) { messages.push(message); } };
  t.after(() => { if (original) globalThis.self = original; else delete globalThis.self; });
  if (!encodeInWorker) { await import('../src/audio/encode.worker.ts'); encodeInWorker = self.onmessage; }
  await encodeInWorker({ data });
  assert.ok(!messages.some(message => message.error), JSON.stringify(messages));
  return { bytes: messages.find(message => message.result).result, messages };
}

test('worker crops the warmed loop before measuring levels and writing stereo WAV', async t => {
  const { bytes, messages } = await workerResult(t, {
    channels: [new Float32Array([10, 10, .25, -.5, .5, -.25, 10]), new Float32Array([10, 10, -.25, .5, -.5, .25, 10])],
    sampleRate: 44100, start: 2, frames: 4, loop: true, format: 'wav',
  });
  const wav = new DataView(bytes);
  assert.equal(bytes.byteLength, 44 + 4 * 2 * 2);
  assert.equal(wav.getInt16(44, true), 8192, 'Warm-up peaks do not reduce the exported level');
  assert.equal(wav.getInt16(46, true), -8192, 'Left and right channels stay interleaved');
  assert.equal(wav.getInt16(48, true), -16384);
  assert.equal(messages.at(-2).progress, 1);
});

test('worker retains note decay, trims only excess silence and normalizes the output peak', async t => {
  const channels = [new Float32Array(200), new Float32Array(200)];
  channels[0][120] = 2; channels[1][120] = -2;
  const { bytes } = await workerResult(t, { channels, sampleRate: 100, start: 0, frames: 100, loop: false, format: 'wav' });
  const wav = new DataView(bytes);
  assert.equal(bytes.byteLength, 44 + 124 * 2 * 2, 'Decay is followed by 30 ms of silence');
  assert.ok(Math.abs(wav.getInt16(44 + 120 * 4, true) / 32767 - .98) < .0001);
  assert.ok(Math.abs(wav.getInt16(46 + 120 * 4, true) / 32768 + .98) < .0001);
});
