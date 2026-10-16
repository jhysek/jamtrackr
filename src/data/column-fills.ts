import { ROWS, type Cell } from '../types';

export type FillGroup = 'Drums' | 'Bass' | 'Melody' | 'Atmosphere';
export interface ColumnFill { id: string; group: FillGroup; name: string; instrument: string }
export interface ChordProgression { id: string; name: string; major: number[]; minor: number[]; chromatic?: boolean }
type Scale = { root: number; mode: 'major' | 'minor' };

export const CHORD_PROGRESSIONS: ChordProgression[] = [
  { id: 'pop', name: 'Pop', major: [0, 7, 9, 5], minor: [0, 8, 3, 10] },
  { id: 'cadence', name: 'Cadence', major: [0, 5, 7, 0], minor: [0, 5, 7, 0] },
  { id: 'fifties', name: 'Fifties', major: [0, 9, 5, 7], minor: [0, 8, 5, 7] },
  { id: 'rock', name: 'Rock', major: [0, 7, 5, 7], minor: [0, 10, 8, 10] },
  { id: 'descending', name: 'Descending', major: [5, 4, 2, 0], minor: [0, 10, 8, 7] },
  { id: 'canon', name: 'Canon', major: [0, 7, 9, 4], minor: [0, 7, 8, 3] },
  { id: 'turnaround', name: 'Turnaround', major: [2, 7, 0, 9], minor: [8, 7, 0, 5] },
  { id: 'dark-ritual', name: 'Dark ritual', major: [9, 5, 9, 4], minor: [0, 8, 0, 7] },
  { id: 'suspense', name: 'Suspense', major: [9, 4, 5, 4], minor: [0, 7, 8, 7] },
  { id: 'drone', name: 'Drone', major: [0, 0, 0, 0], minor: [0, 0, 0, 0] },
  { id: 'phrygian', name: 'Phrygian tension', major: [0, 1, 0, 1], minor: [0, 1, 0, 1], chromatic: true },
  { id: 'tritone', name: 'Tritone tension', major: [0, 6, 1, 0], minor: [0, 6, 1, 0], chromatic: true },
];
const MAJOR_NUMERAL: Record<number, string> = { 0: 'I', 1: '♭II', 2: 'ii', 4: 'iii', 5: 'IV', 6: '♭V', 7: 'V', 9: 'vi' };
const MINOR_NUMERAL: Record<number, string> = { 0: 'i', 1: '♭II', 3: 'III', 5: 'iv', 6: '♭V', 7: 'v', 8: 'VI', 10: 'VII' };
export function progressionLabel(progression: ChordProgression, mode: 'major' | 'minor') {
  const degrees = mode === 'major' ? progression.major : progression.minor;
  const names = mode === 'major' ? MAJOR_NUMERAL : MINOR_NUMERAL;
  return `${progression.name}${progression.chromatic ? ' (chromatic)' : ''} · ${degrees.map(degree => names[degree]).join('–')}`;
}
function chordDegrees(scale: Scale, progression: string) {
  const match = CHORD_PROGRESSIONS.find(item => item.id === progression) ?? CHORD_PROGRESSIONS[0];
  return scale.mode === 'major' ? match.major : match.minor;
}
type Hit = { row: number; instrument: string; volume: number; note?: number; add?: number };

const BAR = 16;
const hit = (row: number, instrument: string, volume: number, note?: number, add = 0): Hit => ({ row, instrument, volume, note, add });

function grid(): (Cell | null)[] {
  return Array.from({ length: ROWS }, () => null);
}
function write(cells: (Cell | null)[], index: number, cell: Cell) {
  if (cells[index]) throw new Error(`Column fill overlap at row ${index}`);
  cells[index] = cell;
}
function pitch(scale: Scale, progression: string, bar: number, base: number, add = 0) {
  return base + ((scale.root + chordDegrees(scale, progression)[bar]) % 12) + add;
}
function loop(hits: Hit[], pitched?: { scale: Scale; progression: string; base: number }) {
  const cells = grid();
  for (let bar = 0; bar < ROWS / BAR; bar++) {
    for (const item of hits) {
      const note = item.note ?? (pitched ? pitch(pitched.scale, pitched.progression, bar, pitched.base, item.add) : 60);
      write(cells, bar * BAR + item.row, { note, instrument: item.instrument, volume: item.volume });
    }
  }
  return cells;
}

const backbeat = [
  hit(0, 'kick-punch', 88), hit(2, 'hat-tight', 42), hit(4, 'snare-soft', 74), hit(6, 'hat-tight', 36),
  hit(8, 'kick-punch', 84), hit(10, 'hat-tight', 46), hit(12, 'snare-soft', 72), hit(14, 'hat-tight', 34),
];
const floor = [
  hit(0, 'kick-punch', 90), hit(2, 'hat-tight', 40), hit(4, 'kick-punch', 82), hit(6, 'hat-tight', 36),
  hit(8, 'kick-punch', 88), hit(10, 'hat-open', 58), hit(12, 'kick-punch', 80), hit(14, 'hat-tight', 38),
];
const halftime = [
  hit(0, 'kick-deep', 90), hit(2, 'hat-tight', 32), hit(4, 'hat-tight', 40), hit(6, 'hat-tight', 30),
  hit(8, 'snare-soft', 78), hit(10, 'hat-tight', 36), hit(12, 'hat-tight', 34), hit(14, 'hat-open', 52),
];
const breakbeat = [
  hit(0, 'kick-punch', 88), hit(2, 'hat-tight', 40), hit(4, 'snare-crisp', 74), hit(6, 'kick-punch', 70), hit(7, 'rim', 42),
  hit(8, 'hat-tight', 36), hit(10, 'kick-punch', 80), hit(12, 'snare-crisp', 76), hit(14, 'hat-tight', 34), hit(15, 'rim', 36),
];

function barFill() {
  const cells = loop(backbeat);
  const start = ROWS - BAR;
  for (let row = 0; row < BAR; row++) cells[start + row] = null;
  for (const item of [
    hit(0, 'kick-punch', 86), hit(2, 'hat-tight', 36), hit(4, 'snare-crisp', 74),
    hit(6, 'tom-high', 62), hit(8, 'tom-high', 66), hit(10, 'tom-mid', 72),
    hit(12, 'tom-low', 78), hit(14, 'tom-low', 84), hit(15, 'crash', 68),
  ]) write(cells, start + item.row, { note: 60, instrument: item.instrument, volume: item.volume });
  return cells;
}
function shaker() {
  return loop([0, 2, 4, 6, 8, 10, 12, 14].map(row => hit(row, 'shaker', row % 4 === 0 ? 56 : 34)));
}
function arcade() {
  const cells = loop([hit(0, 'kick-chip', 86), hit(4, 'snare-chip', 72), hit(8, 'kick-chip', 82), hit(12, 'snare-chip', 70)]);
  for (let index = 0; index < ROWS; index++) {
    if (cells[index]) continue;
    write(cells, index, { note: 60, instrument: 'hat-tight', volume: index % 2 ? 26 : 38 });
  }
  return cells;
}

export const COLUMN_FILLS: ColumnFill[] = [
  { id: 'drums-backbeat', group: 'Drums', name: 'Backbeat', instrument: 'kick-punch' },
  { id: 'drums-floor', group: 'Drums', name: 'Four on the floor', instrument: 'kick-punch' },
  { id: 'drums-halftime', group: 'Drums', name: 'Half-time', instrument: 'kick-deep' },
  { id: 'drums-break', group: 'Drums', name: 'Break', instrument: 'kick-punch' },
  { id: 'drums-arcade', group: 'Drums', name: 'Arcade hats', instrument: 'kick-chip' },
  { id: 'drums-swing', group: 'Drums', name: 'Swing', instrument: 'kick-punch' },
  { id: 'drums-bounce', group: 'Drums', name: 'Bounce', instrument: 'kick-808' },
  { id: 'drums-boom', group: 'Drums', name: 'Boom-bap', instrument: 'kick-punch' },
  { id: 'drums-onedrop', group: 'Drums', name: 'One drop', instrument: 'kick-deep' },
  { id: 'drums-tresillo', group: 'Drums', name: 'Tresillo', instrument: 'kick-punch' },
  { id: 'drums-shaker', group: 'Drums', name: 'Shaker', instrument: 'shaker' },
  { id: 'drums-fill', group: 'Drums', name: 'Bar fill', instrument: 'kick-punch' },
  { id: 'bass-roots', group: 'Bass', name: 'Root notes', instrument: 'bass-warm' },
  { id: 'bass-pulse', group: 'Bass', name: 'Every beat', instrument: 'bass-round' },
  { id: 'bass-offbeat', group: 'Bass', name: 'Offbeats', instrument: 'bass-dark' },
  { id: 'bass-octave', group: 'Bass', name: 'Octave hops', instrument: 'bass-sub' },
  { id: 'bass-fifths', group: 'Bass', name: 'Roots and fifths', instrument: 'bass-round' },
  { id: 'bass-climb', group: 'Bass', name: 'Climb', instrument: 'bass-rubber' },
  { id: 'bass-sync', group: 'Bass', name: 'Syncopated', instrument: 'bass-fm' },
  { id: 'bass-arp', group: 'Bass', name: 'Arpeggio', instrument: 'bass-pluck' },
  { id: 'bass-gallop', group: 'Bass', name: 'Gallop', instrument: 'bass-warm' },
  { id: 'bass-chip', group: 'Bass', name: 'Chip line', instrument: 'bass-arcade' },
  { id: 'bass-off-octave', group: 'Bass', name: 'Offbeat octaves', instrument: 'bass-dark' },
  { id: 'melody-pluck', group: 'Melody', name: 'High plucks', instrument: 'pluck-crystal' },
  { id: 'melody-motif', group: 'Melody', name: 'Bell motif', instrument: 'bell-digital' },
  { id: 'melody-echo', group: 'Melody', name: 'Chip echo', instrument: 'chip-pluck' },
  { id: 'atmosphere-held', group: 'Atmosphere', name: 'Held chords', instrument: 'pad-warm' },
  { id: 'atmosphere-bed', group: 'Atmosphere', name: 'Soft bed', instrument: 'pad-cloud' },
  { id: 'atmosphere-pulse', group: 'Atmosphere', name: 'Half-bar pulses', instrument: 'pad-dark' },
  { id: 'atmosphere-offbeat', group: 'Atmosphere', name: 'Offbeat pads', instrument: 'pad-dark' },
  { id: 'atmosphere-fifths', group: 'Atmosphere', name: 'Fifth lifts', instrument: 'pad-warm' },
  { id: 'atmosphere-strings', group: 'Atmosphere', name: 'Late strings', instrument: 'strings-soft' },
];

const build: Record<string, (scale: Scale, progression: string) => (Cell | null)[]> = {
  'drums-backbeat': () => loop(backbeat),
  'drums-floor': () => loop(floor),
  'drums-halftime': () => loop(halftime),
  'drums-break': () => loop(breakbeat),
  'drums-arcade': arcade,
  'drums-swing': () => loop([
    hit(0, 'kick-punch', 88), hit(3, 'hat-tight', 40), hit(4, 'snare-soft', 74), hit(7, 'hat-tight', 34),
    hit(8, 'kick-punch', 84), hit(11, 'hat-tight', 42), hit(12, 'snare-soft', 72), hit(15, 'hat-tight', 32),
  ]),
  'drums-bounce': () => loop([
    hit(0, 'kick-808', 90), hit(1, 'hat-tight', 28), hit(2, 'hat-tight', 36), hit(3, 'hat-tight', 24),
    hit(4, 'clap', 76), hit(5, 'hat-tight', 30), hit(6, 'kick-808', 78), hit(7, 'hat-tight', 26),
    hit(8, 'hat-tight', 34), hit(9, 'hat-tight', 24), hit(10, 'kick-808', 84), hit(11, 'hat-tight', 28),
    hit(12, 'clap', 74), hit(13, 'hat-tight', 26), hit(14, 'hat-tight', 32), hit(15, 'hat-tight', 22),
  ]),
  'drums-boom': () => loop([
    hit(0, 'kick-punch', 88), hit(2, 'hat-tight', 40), hit(4, 'snare-crisp', 76), hit(6, 'hat-tight', 34), hit(7, 'snare-soft', 42),
    hit(8, 'hat-tight', 36), hit(10, 'kick-punch', 82), hit(12, 'snare-crisp', 74), hit(14, 'hat-tight', 32), hit(15, 'snare-soft', 36),
  ]),
  'drums-onedrop': () => loop([
    hit(0, 'rim', 28), hit(2, 'hat-tight', 36), hit(4, 'shaker', 40), hit(6, 'hat-tight', 32),
    hit(8, 'kick-deep', 88), hit(10, 'hat-open', 52), hit(12, 'shaker', 38), hit(14, 'hat-tight', 34),
  ]),
  'drums-tresillo': () => loop([
    hit(0, 'kick-punch', 90), hit(2, 'hat-tight', 34), hit(4, 'rim', 48), hit(6, 'kick-punch', 82),
    hit(8, 'hat-tight', 36), hit(10, 'kick-punch', 86), hit(12, 'rim', 46), hit(14, 'hat-tight', 32),
  ]),
  'drums-shaker': shaker,
  'drums-fill': barFill,
  'bass-roots': (scale, progression) => loop([hit(0, 'bass-warm', 82)], { scale, progression, base: 36 }),
  'bass-pulse': (scale, progression) => loop([0, 4, 8, 12].map(row => hit(row, 'bass-round', 74)), { scale, progression, base: 36 }),
  'bass-offbeat': (scale, progression) => loop([2, 6, 10, 14].map(row => hit(row, 'bass-dark', 70)), { scale, progression, base: 36 }),
  'bass-octave': (scale, progression) => loop([hit(0, 'bass-sub', 78), hit(8, 'bass-sub', 74, undefined, 12)], { scale, progression, base: 36 }),
  'bass-fifths': (scale, progression) => loop([hit(0, 'bass-round', 80), hit(4, 'bass-round', 72, undefined, 7), hit(8, 'bass-round', 78), hit(12, 'bass-round', 70, undefined, 7)], { scale, progression, base: 36 }),
  'bass-climb': (scale, progression) => loop([hit(0, 'bass-rubber', 80), hit(4, 'bass-rubber', 74, undefined, 7), hit(8, 'bass-rubber', 76, undefined, 12), hit(12, 'bass-rubber', 68, undefined, 7)], { scale, progression, base: 36 }),
  'bass-sync': (scale, progression) => loop([hit(0, 'bass-fm', 82), hit(6, 'bass-fm', 70, undefined, 7), hit(8, 'bass-fm', 78), hit(14, 'bass-fm', 68, undefined, 12)], { scale, progression, base: 36 }),
  'bass-arp': (scale, progression) => loop([0, 2, 4, 6, 8, 10, 12, 14].map((row, index) => hit(row, 'bass-pluck', index % 2 ? 62 : 74, undefined, [0, 7, 12, 7][index % 4])), { scale, progression, base: 36 }),
  'bass-gallop': (scale, progression) => loop([hit(0, 'bass-warm', 80), hit(3, 'bass-warm', 60, undefined, 7), hit(4, 'bass-warm', 74), hit(8, 'bass-warm', 78, undefined, 12), hit(11, 'bass-warm', 58, undefined, 7), hit(12, 'bass-warm', 72)], { scale, progression, base: 36 }),
  'bass-chip': (scale, progression) => loop([0, 2, 4, 6, 8, 10, 12, 14].map((row, index) => hit(row, 'bass-arcade', index % 2 ? 60 : 74, undefined, [0, 0, 7, 7, 12, 7, 0, 7][index])), { scale, progression, base: 36 }),
  'bass-off-octave': (scale, progression) => loop([hit(2, 'bass-dark', 72), hit(6, 'bass-dark', 66, undefined, 12), hit(10, 'bass-dark', 70), hit(14, 'bass-dark', 64, undefined, 12)], { scale, progression, base: 36 }),
  'melody-pluck': (scale, progression) => loop([0, 4, 8, 12].map(row => hit(row, 'pluck-crystal', 68)), { scale, progression, base: 72 }),
  'melody-motif': (scale, progression) => loop([hit(0, 'bell-digital', 70), hit(2, 'bell-digital', 58, undefined, 7), hit(4, 'bell-digital', 66, undefined, 12), hit(8, 'bell-digital', 62, undefined, 7), hit(12, 'bell-digital', 64)], { scale, progression, base: 72 }),
  'melody-echo': (scale, progression) => loop([hit(0, 'chip-pluck', 72), hit(3, 'chip-pluck', 60, undefined, 7), hit(6, 'chip-pluck', 66, undefined, 12), hit(8, 'chip-pluck', 64, undefined, 7), hit(11, 'chip-pluck', 58), hit(14, 'chip-pluck', 62, undefined, 7)], { scale, progression, base: 60 }),
  'atmosphere-held': (scale, progression) => loop([hit(0, 'pad-warm', 55)], { scale, progression, base: 60 }),
  'atmosphere-bed': (scale, progression) => loop([hit(0, 'pad-cloud', 48)], { scale, progression, base: 48 }),
  'atmosphere-pulse': (scale, progression) => loop([hit(0, 'pad-dark', 60), hit(8, 'pad-dark', 60, -1)], { scale, progression, base: 60 }),
  'atmosphere-offbeat': (scale, progression) => loop([hit(2, 'pad-dark', 58), hit(6, 'pad-dark', 40, -1), hit(10, 'pad-dark', 54), hit(14, 'pad-dark', 40, -1)], { scale, progression, base: 60 }),
  'atmosphere-fifths': (scale, progression) => loop([hit(0, 'pad-warm', 52), hit(8, 'pad-warm', 48, undefined, 7)], { scale, progression, base: 60 }),
  'atmosphere-strings': (scale, progression) => loop([hit(8, 'strings-soft', 50)], { scale, progression, base: 48 }),
};

export function columnFillRows(id: string, scale: Scale, progression = 'pop') {
  const fill = build[id];
  if (!fill) throw new Error(`Unknown column fill: ${id}`);
  return fill(scale, progression);
}
