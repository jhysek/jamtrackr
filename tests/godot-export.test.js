import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createProject } from '../src/data/templates.ts';
import { VSCO_LIBRARY } from '../src/data/instruments.ts';
import { godotSequence } from '../src/lib/godot-sequence.ts';
import { zip } from '../src/lib/zip.ts';
import { exportGodot } from '../src/audio/godot-export.ts';
import { godotAddon } from '../src/lib/godot-addon.ts';
import { encodeWav } from '../src/audio/pcm.ts';

function fixture() {
  const project = createProject('blank');
  project.customSamples.push({ id: 'sustain', name: 'Test sustain', category: 'Custom', url: 'data:audio/wav;base64,AAAA',
    rootNote: 60, gain: .6, attack: .1, release: .2, loop: { start: .1, end: .5 }, source: 'Test source', license: 'CC0' });
  const a = project.patterns[0]; a.id = 'a';
  a.rows[0][0] = { note: 60, instrument: 'sustain', volume: 80 };
  a.rows[0][1] = { note: 72, instrument: 'piano', volume: 65 };
  a.rows[4][0] = { note: -1, instrument: 'unused-off-only', volume: 75 };
  a.rows[60][0] = { note: 72, instrument: 'sustain', volume: 70 };
  const b = structuredClone(a); b.id = 'b'; b.rows.forEach(row => row.fill(null));
  b.rows[4][0] = { note: 67, instrument: 'piano', volume: 50 };
  project.patterns.push(b); project.order = ['a', 'b', 'a']; project.tracks[0].pan = -.4;
  return project;
}

function audio(t) {
  const original = globalThis.OfflineAudioContext;
  const rate = 44100;
  const channels = [Float32Array.from({ length: rate * 2 }, (_, i) => .1 * Math.sin(i * 2 * Math.PI * 220 / rate))];
  globalThis.OfflineAudioContext = class {
    constructor() { this.sampleRate = rate; }
    async decodeAudioData() { return { numberOfChannels: 1, sampleRate: rate, length: channels[0].length, getChannelData: i => channels[i] }; }
  };
  t.after(() => { if (original) globalThis.OfflineAudioContext = original; else delete globalThis.OfflineAudioContext; });
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url); assert.ok('signal' in options);
    return new Response(new Uint8Array(encodeWav(channels, rate)));
  });
  return urls;
}

function unzipStored(buffer) {
  const view = new DataView(buffer), entries = new Map(); let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    assert.equal(view.getUint16(offset + 8, true), 0);
    const size = view.getUint32(offset + 18, true), length = view.getUint16(offset + 26, true), extra = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, offset + 30, length));
    const start = offset + 30 + length + extra;
    entries.set(name, new Uint8Array(buffer.slice(start, start + size))); offset = start + size;
  }
  assert.equal(view.getUint32(offset, true), 0x02014b50);
  assert.equal(view.getUint32(buffer.byteLength - 22, true), 0x06054b50);
  return entries;
}

test('downloadable Godot addon contains the current player, scene, UIDs and offline documentation', async () => {
  const blob = await godotAddon();
  assert.equal(blob.type, 'application/zip');
  const files = unzipStored(await blob.arrayBuffer());
  const expected = [
    'addons/trackr/sequence_loader.gd', 'addons/trackr/sequence_loader.gd.uid',
    'addons/trackr/trackr_player.gd', 'addons/trackr/trackr_player.gd.uid',
    'addons/trackr/trackr_player.tscn', 'README.md', 'FORMAT.md',
  ];
  assert.deepEqual([...files.keys()].sort(), expected.sort());
  for (const name of expected) {
    assert.deepEqual(files.get(name), new Uint8Array(readFileSync(`godot/${name}`)), name);
  }
});

test('Godot sequence preserves rows, OFFs, per-cell sounds and repeated order without seconds or unused samples', () => {
  const project = fixture(), original = structuredClone(project);
  const sequence = godotSequence(project, project.order, true);
  assert.deepEqual(sequence.order, ['a', 'b', 'a']);
  assert.equal(sequence.patterns.length, 2); assert.equal(sequence.patterns[0].row_count, 64);
  assert.deepEqual(sequence.patterns[0].events.find(e => e.row === 4), { row: 4, track: 0, op: 'note_off' });
  assert.deepEqual(sequence.samples.map(s => s.id), ['sustain', 'piano']);
  assert.equal(sequence.samples[0].root_note, 60); assert.deepEqual(sequence.samples[0].loop, { start: .1, end: .5 });
  assert.equal(sequence.tracks[0].pan, -.4); assert.equal(sequence.rows_per_beat, 4);
  assert.deepEqual(project, original);
  const pattern = godotSequence(project, ['b'], false);
  assert.deepEqual(pattern.order, ['b']); assert.deepEqual(pattern.samples.map(s => s.id), ['piano']); assert.equal(pattern.loop, false);
});

test('Godot export bakes active-track mute/solo and ignores hidden tracks and OFF-only sample references', () => {
  const project = fixture(); project.tracks[1].solo = true; project.tracks[4].solo = true;
  project.patterns[0].rows[0][4] = { note: 60, instrument: 'missing-hidden-sample', volume: 75 };
  let sequence = godotSequence(project, ['a'], false);
  assert.equal(sequence.tracks.length, 4); assert.equal(sequence.tracks[0].volume, 0);
  assert.deepEqual(sequence.samples.map(s => s.id), ['piano']);
  assert.ok(sequence.patterns[0].events.every(e => e.track === 1));
  project.tracks[1].mute = true;
  sequence = godotSequence(project, ['a'], false);
  assert.equal(sequence.samples.length, 0); assert.equal(sequence.patterns[0].events.length, 0);
  assert.throws(() => godotSequence(project, [], false), /at least one pattern/);
  assert.throws(() => godotSequence(project, ['missing'], false), /Missing pattern/);
  project.tracks[1].solo = false; project.patterns[0].rows[0][0].instrument = 'missing';
  assert.throws(() => godotSequence(project, ['a'], false), /Missing sample/);
});

test('Godot ZIP contains portable PCM WAVs and credits; emits fixtures for real Godot integration tests', async t => {
  const urls = audio(t), project = fixture(), progress = [];
  const blob = await exportGodot(project, project.order, true, update => progress.push(update.progress));
  assert.equal(blob.type, 'application/zip'); assert.equal(urls.length, 2);
  assert.ok(urls[0].startsWith('data:')); assert.ok(urls[1].endsWith('piano.wav'));
  assert.equal(progress.at(-1), 1); assert.ok(progress.every((v, i) => !i || v >= progress[i - 1]));
  const buffer = await blob.arrayBuffer(), files = unzipStored(buffer);
  const sequence = JSON.parse(new TextDecoder().decode(files.get('sequence.json')));
  assert.equal(files.size, sequence.samples.length + 3);
  for (const sample of sequence.samples) {
    const wav = files.get(sample.file), view = new DataView(wav.buffer);
    assert.equal(new TextDecoder().decode(wav.slice(0, 4)), 'RIFF');
    assert.equal(view.getUint16(20, true), 1); assert.equal(view.getUint16(34, true), 16);
    assert.equal(view.getUint32(24, true), 44100);
  }
  assert.match(new TextDecoder().decode(files.get('CREDITS.txt')), /Test source/);
  mkdirSync('output/godot/fixture/samples', { recursive: true });
  writeFileSync('output/godot/fixture.zip', new Uint8Array(buffer));
  for (const [name, bytes] of files) writeFileSync(`output/godot/fixture/${name}`, bytes);
  const short = structuredClone(sequence);
  short.order = ['a']; short.patterns = [{ ...short.patterns[0], row_count: 2, events: short.patterns[0].events.filter(e => e.row < 2) }]; short.loop = false;
  writeFileSync('output/godot/fixture/short.json', JSON.stringify(short));
  const bad = structuredClone(short); bad.patterns[0].events[0].sample = 'missing';
  writeFileSync('output/godot/fixture/invalid.json', JSON.stringify(bad));
  const tiny = structuredClone(short);
  tiny.order = ['a']; tiny.patterns[0].events = [{ row: 0, track: 0, op: 'note_on', sample: 'tiny', note: 60, volume: 100 }];
  tiny.samples = [{ id: 'tiny', file: 'samples/tiny.wav', root_note: 60, gain: 1, attack: .003, release: .012 }];
  writeFileSync('output/godot/fixture/tiny.json', JSON.stringify(tiny));
  writeFileSync('output/godot/fixture/samples/tiny.wav', new Uint8Array(encodeWav([Float32Array.from({ length: 176 }, (_, i) => .2 * Math.sin(i * Math.PI / 10))], 44100)));
});

test('Godot exporter embeds cloud samples instead of leaving network dependencies', async t => {
  const urls = audio(t), project = fixture(), id = VSCO_LIBRARY[0].id;
  project.patterns[0].rows.forEach(row => row.fill(null));
  project.patterns[0].rows[0][0] = { note: 60, instrument: id, volume: 50 };
  const files = unzipStored(await (await exportGodot(project, ['a'], false)).arrayBuffer());
  assert.deepEqual(urls, [VSCO_LIBRARY[0].url]);
  const sequence = JSON.parse(new TextDecoder().decode(files.get('sequence.json')));
  assert.equal(sequence.samples[0].id, id); assert.equal(sequence.samples[0].file, 'samples/0000.wav');
  assert.equal(sequence.samples[0].url, undefined);
});

test('Godot export cancellation interrupts loading/decoding/ZIP packing and reports missing sounds', async t => {
  audio(t); const project = fixture();
  let controller = new AbortController(); controller.abort();
  await assert.rejects(exportGodot(project, project.order, true, undefined, controller.signal), { name: 'AbortError' });
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(exportGodot(project, project.order, true), /could not be loaded/);
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
  }));
  controller = new AbortController();
  const pending = exportGodot(project, project.order, true, undefined, controller.signal);
  controller.abort(); await assert.rejects(pending, { name: 'AbortError' });
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([0])));
  t.mock.method(globalThis.OfflineAudioContext.prototype, 'decodeAudioData', () => new Promise(() => {}));
  controller = new AbortController();
  const decoding = exportGodot(project, project.order, true, undefined, controller.signal);
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(decoding, { name: 'AbortError' });
  controller = new AbortController();
  await assert.rejects(zip([{ name: 'large.wav', data: new Uint8Array(2 * 1024 * 1024) }], controller.signal,
    () => controller.abort()), { name: 'AbortError' });
});
