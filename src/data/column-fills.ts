import { ROWS, type Cell } from '../types';

export type FillGroup = 'Drums' | 'Bass' | 'Atmosphere';
export interface ColumnFill { id: string; group: FillGroup; name: string; instrument: string }
type Scale = { root: number; mode: 'major' | 'minor' };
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
function degrees(scale: Scale) {
  return scale.mode === 'major' ? [0, 7, 9, 5] : [0, 8, 3, 10];
}
function pitch(scale: Scale, bar: number, base: number, add = 0) {
  return base + ((scale.root + degrees(scale)[bar]) % 12) + add;
}
function loop(hits: Hit[], pitched?: { scale: Scale; base: number }) {
  const cells = grid();
  for (let bar = 0; bar < ROWS / BAR; bar++) {
    for (const item of hits) {
      const note = item.note ?? (pitched ? pitch(pitched.scale, bar, pitched.base, item.add) : 60);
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
  { id: 'bass-roots', group: 'Bass', name: 'Root notes', instrument: 'bass-warm' },
  { id: 'bass-pulse', group: 'Bass', name: 'Every beat', instrument: 'bass-round' },
  { id: 'bass-offbeat', group: 'Bass', name: 'Offbeats', instrument: 'bass-dark' },
  { id: 'bass-octave', group: 'Bass', name: 'Octave hops', instrument: 'bass-sub' },
  { id: 'atmosphere-held', group: 'Atmosphere', name: 'Held chords', instrument: 'pad-warm' },
  { id: 'atmosphere-bed', group: 'Atmosphere', name: 'Soft bed', instrument: 'pad-cloud' },
  { id: 'atmosphere-pulse', group: 'Atmosphere', name: 'Half-bar pulses', instrument: 'pad-dark' },
];

const build: Record<string, (scale: Scale) => (Cell | null)[]> = {
  'drums-backbeat': () => loop(backbeat),
  'drums-floor': () => loop(floor),
  'drums-halftime': () => loop(halftime),
  'drums-break': () => loop(breakbeat),
  'drums-arcade': arcade,
  'bass-roots': scale => loop([hit(0, 'bass-warm', 82)], { scale, base: 36 }),
  'bass-pulse': scale => loop([0, 4, 8, 12].map(row => hit(row, 'bass-round', 74)), { scale, base: 36 }),
  'bass-offbeat': scale => loop([2, 6, 10, 14].map(row => hit(row, 'bass-dark', 70)), { scale, base: 36 }),
  'bass-octave': scale => loop([hit(0, 'bass-sub', 78), hit(8, 'bass-sub', 74, undefined, 12)], { scale, base: 36 }),
  'atmosphere-held': scale => loop([hit(0, 'pad-warm', 55)], { scale, base: 60 }),
  'atmosphere-bed': scale => loop([hit(0, 'pad-cloud', 48)], { scale, base: 48 }),
  'atmosphere-pulse': scale => loop([hit(0, 'pad-dark', 60), hit(8, 'pad-dark', 60, -1)], { scale, base: 60 }),
};

export function columnFillRows(id: string, scale: Scale) {
  const fill = build[id];
  if (!fill) throw new Error(`Unknown column fill: ${id}`);
  return fill(scale);
}
