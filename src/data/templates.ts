import { MAX_TRACKS, ROWS, type Cell, type Editor, type Pattern, type Project } from '../types';

export type Mood = 'adventure' | 'calm' | 'tension' | 'action' | 'synthwave' | 'chiptune' | 'blank';
export const MOODS = [
  { id: 'synthwave' as Mood, name: 'Neon afterglow', label: 'SYNTHWAVE', description: 'Warm analog bass. Midnight skies. One more run.', bpm: 104, color: '#b29aff', symbol: '◒' },
  { id: 'chiptune' as Mood, name: 'Pocket quest', label: 'CHIPTUNE', description: '8-bit melodies for your next little adventure.', bpm: 132, color: '#80d8bd', symbol: '▦' },
  { id: 'adventure' as Mood, name: 'Little adventure', label: 'ADVENTURE', description: 'Sparkling melodies and a world to explore.', bpm: 112, color: '#8faedf', symbol: '✦' },
  { id: 'calm' as Mood, name: 'Beyond the horizon', label: 'CALM', description: 'Soft keys. Slow mornings. Room to breathe.', bpm: 86, color: '#79d7bd', symbol: '≈' },
  { id: 'tension' as Mood, name: 'Something in the shadows', label: 'TENSION', description: 'Dark pulses for whatever is behind that door.', bpm: 100, color: '#e0b87a', symbol: '◈' },
  { id: 'action' as Mood, name: 'One life left', label: 'ACTION', description: 'Fast drums and a little arcade adrenaline.', bpm: 140, color: '#f395ad', symbol: 'ϟ' },
];
export const blankPattern = (name = 'New pattern'): Pattern => ({
  id: crypto.randomUUID(), name, rows: Array.from({ length: ROWS }, () => Array(MAX_TRACKS).fill(null)),
});
const cell = (note: number, instrument: string, volume = 75): Cell => ({ note, instrument, volume });

export function createProject(mood: Mood): Project {
  const config = MOODS.find(m => m.id === mood);
  const instruments = mood === 'synthwave' ? ['kick-punch', 'bass-warm', 'lead-neon', 'pad-warm']
    : mood === 'chiptune' ? ['kick-chip', 'chip-triangle', 'chip-pulse25', 'chip-arp']
    : mood === 'calm' ? ['kick-soft', 'bass-round', 'piano', 'pad-cloud']
    : mood === 'tension' ? ['kick-deep', 'bass-dark', 'pluck-dusk', 'pad-dark']
    : mood === 'action' ? ['kick-punch', 'bass-arcade', 'lead-pixel', 'arp-crystal']
    : ['kick-soft', 'bass-round', 'pluck-crystal', 'pad-cloud'];
  const main = blankPattern(mood === 'blank' ? 'Pattern 01' : 'Main theme');
  const root = mood === 'tension' ? 2 : 0;
  const project: Project = {
    version: 1, id: crypto.randomUUID(), title: config?.name ?? 'My first soundtrack',
    bpm: config?.bpm ?? 120, trackCount: 4, scale: { root, mode: mood === 'blank' ? 'major' : 'minor' },
    tracks: Array.from({ length: MAX_TRACKS }, (_, i) => ({ name: ['Drums', 'Bass', 'Melody', 'Atmosphere'][i] ?? `Track ${i + 1}`,
      instrument: instruments[i] ?? 'pluck-crystal', volume: [0.8, 0.7, 0.66, 0.38][i] ?? 0.65,
      pan: [0, 0, -0.12, 0.18][i] ?? 0, mute: false, solo: false })),
    patterns: [main], order: [main.id], customSamples: [],
  };
  if (mood === 'blank') return project;
  const roots = [0, 8, 3, 10];
  const melody = [0, 7, 12, 10, 7, 3, 5, 7, 8, 12, 15, 12, 7, 5, 3, 2];
  for (let row = 0; row < ROWS; row++) {
    const chord = roots[Math.floor(row / 16)] + root;
    if (row % 4 === 0) main.rows[row][0] = cell(60, row % 8 === 4 ? 'snare-soft' : instruments[0], row % 8 === 4 ? 62 : 85);
    else if (row % 4 === 2) main.rows[row][0] = cell(60, 'hat-tight', 35 + (row % 8) * 2);
    if (row % 8 === 0 || (mood === 'action' && row % 4 === 0)) {
      main.rows[row][1] = cell(36 + chord, instruments[1], 80);
      main.rows[row + 3][1] = cell(-1, instruments[1]);
    }
    if (row % 4 === 0) {
      main.rows[row][2] = cell(60 + root + melody[row / 4], instruments[2], row % 8 === 0 ? 75 : 58);
      main.rows[row + 3][2] = cell(-1, instruments[2]);
    }
    if (row % 16 === 0) main.rows[row][3] = cell(48 + chord, instruments[3], 55);
  }
  const variation: Pattern = { ...structuredClone(main), id: crypto.randomUUID(), name: 'Variation' };
  variation.rows.forEach((row, i) => { if (row[2]?.note !== undefined && row[2]!.note >= 0 && i >= 32) row[2]!.note += 12; });
  const intro: Pattern = { ...structuredClone(main), id: crypto.randomUUID(), name: 'Intro' };
  intro.rows.forEach(row => { row[0] = null; row[2] = null; });
  project.patterns.push(variation, intro);
  project.order = [intro.id, main.id, main.id, variation.id];
  return project;
}
export function defaultEditor(project: Project): Editor {
  return { patternId: project.patterns[0].id, cursor: { row: 0, track: 2, field: 0 }, octave: 4, step: 1,
    instrument: project.tracks[2].instrument, scaleLock: false, editMode: false, metronome: false };
}
