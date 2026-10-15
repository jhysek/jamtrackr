import { instrumentFor } from '../data/instruments';
import { MAX_TRACKS, ROWS, type Instrument, type Project } from '../types';

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
const number = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const name = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 120;
export function validateProject(input: unknown): Project {
  const p = input as Project;
  assert(p && p.version === 1, 'Unsupported project version.');
  assert(name(p.id) && name(p.title) && number(p.bpm, 40, 240) && [4, 8, 12, 16].includes(p.trackCount), 'Invalid project settings.');
  assert(p.scale && number(p.scale.root, 0, 11) && Number.isInteger(p.scale.root) && ['major','minor'].includes(p.scale.mode), 'Invalid scale.');
  assert(Array.isArray(p.tracks) && p.tracks.length === MAX_TRACKS, 'A project must contain 16 available tracks.');
  assert(Array.isArray(p.customSamples) && p.customSamples.length <= 200, 'Invalid sample library.');
  for (const sample of p.customSamples) {
    assert(name(sample.id) && name(sample.name) && number(sample.rootNote, 0, 119) && number(sample.gain, 0, 2), 'Invalid sample.');
    assert(['Drums','Bass','Synthwave','Chiptune','Cyberpunk','Glitch','Strings','Atmosphere','Keys','Guitar','Acoustic','FX','Custom'].includes(sample.category) && typeof sample.source === 'string' && typeof sample.license === 'string', 'Invalid sample metadata.');
    assert(typeof sample.url === 'string' && sample.url.length <= 35_000_000 && /^data:audio\/wav;base64,[A-Za-z0-9+/=]+$/.test(sample.url), 'The project contains invalid audio data.');
    if (sample.loop) assert(number(sample.loop.start, 0, 60) && number(sample.loop.end, sample.loop.start + .001, 60), 'Invalid sample loop.');
    if (sample.attack !== undefined) assert(number(sample.attack, .001, 5), 'Invalid sample attack.');
    if (sample.release !== undefined) assert(number(sample.release, .001, 5), 'Invalid sample release.');
    if (sample.duration !== undefined) assert(number(sample.duration, .001, 60), 'Invalid sample duration.');
    if (sample.description !== undefined) assert(typeof sample.description === 'string' && sample.description.length <= 300, 'Invalid sample description.');
    if (sample.tags !== undefined) assert(Array.isArray(sample.tags) && sample.tags.length <= 20 && sample.tags.every(tag => typeof tag === 'string' && tag.length <= 40), 'Invalid sample tags.');
  }
  assert(new Set(p.customSamples.map(s => s.id)).size === p.customSamples.length, 'Duplicate samples in project.');
  const knownInstrument = (id: unknown) => typeof id === 'string' && !!instrumentFor(p, id);
  p.tracks.forEach(t => assert(name(t.name) && knownInstrument(t.instrument) && number(t.volume, 0, 1) && number(t.pan, -1, 1) && typeof t.mute === 'boolean' && typeof t.solo === 'boolean', 'Invalid track.'));
  assert(Array.isArray(p.patterns) && p.patterns.length > 0 && p.patterns.length <= 128, 'A project can contain 1–128 patterns.');
  assert(new Set(p.patterns.map(pattern => pattern.id)).size === p.patterns.length, 'Duplicate patterns.');
  p.patterns.forEach(pattern => {
    assert(name(pattern.id) && name(pattern.name) && Array.isArray(pattern.rows) && pattern.rows.length === ROWS, 'Invalid pattern.');
    pattern.rows.forEach(row => {
      assert(Array.isArray(row) && row.length === MAX_TRACKS, 'Invalid row.');
      row.forEach(cell => { if (cell) assert(Number.isInteger(cell.note) && number(cell.note, -1, 119) && knownInstrument(cell.instrument) && number(cell.volume, 0, 100), 'Invalid note.'); });
    });
  });
  assert(Array.isArray(p.order) && p.order.length > 0 && p.order.length <= 256 && p.order.every(id => p.patterns.some(pattern => pattern.id === id)), 'Invalid song order.');
  return p;
}
export async function asDataURL(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load sample.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error); reader.readAsDataURL(new Blob([blob], { type: 'audio/wav' }));
  });
}
export async function portableProject(project: Project) {
  const result = structuredClone(project);
  const used = new Set([...project.tracks.map(t => t.instrument), ...project.patterns.flatMap(p => p.rows.flat().filter(Boolean).map(c => c!.instrument))]);
  assert(used.size <= 200, 'A portable project can contain at most 200 sounds. Export audio or use fewer sounds.');
  const instruments = await Promise.all([...used].map(async id => {
    const instrument = instrumentFor(project, id)!;
    return { ...instrument, url: instrument.url.startsWith('data:') ? instrument.url : await asDataURL(instrument.url) };
  }));
  result.customSamples = instruments;
  validateProject(result);
  const json = JSON.stringify(result);
  assert(new Blob([json]).size <= 64_000_000, 'This portable project exceeds 64 MB. Export audio or use fewer sounds.');
  return json;
}
export async function importSample(file: File, rootNote: number): Promise<Instrument> {
  if (file.size > 25_000_000) throw new Error('Choose a WAV smaller than 25 MB.');
  const bytes = await file.arrayBuffer();
  const header = new TextDecoder().decode(bytes.slice(0, 12));
  if (!header.startsWith('RIFF') || !header.endsWith('WAVE')) throw new Error('Choose a valid WAV file.');
  const objectURL = URL.createObjectURL(file);
  try {
    return { id: `custom-${crypto.randomUUID()}`, name: file.name.replace(/\.wav$/i, '').slice(0, 100) || 'Custom sound', category: 'Custom',
      url: await asDataURL(objectURL), rootNote, gain: .7, source: file.name, license: 'User supplied' };
  } finally { URL.revokeObjectURL(objectURL); }
}
